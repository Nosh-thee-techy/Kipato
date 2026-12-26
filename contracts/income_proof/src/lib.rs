#![no_std]

//! Income-proof contract.
//! Checks nonce, expiry, wallet and trusted issuer, then asks the UltraHonk
//! verifier to check the proof. The UltraHonk verifier alone does not stop replay.

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, Address, Bytes, BytesN, Env, IntoVal,
    Symbol, Vec,
};

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Verifier,
    Issuer(BytesN<32>),
    Nonce(BytesN<32>),
    Receipt(BytesN<32>),
}

/// Keep receipts and used nonces alive for about 30 days of ledgers.
/// Persistent storage expires unless the TTL is extended.
const RECEIPT_TTL_THRESHOLD: u32 = 100_000;
const RECEIPT_TTL_EXTEND_TO: u32 = 535_000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    UntrustedIssuer = 3,
    ReusedNonce = 4,
    Expired = 5,
    WrongWallet = 6,
    BadPublicInputs = 7,
    ProofRejected = 8,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VerifyResult {
    pub pass: bool,
    pub wallet: BytesN<32>,
    pub threshold_kes: u64,
    pub n_months: u32,
    pub issuer_id: BytesN<32>,
}

/// Public, pseudonymous record of a successful check.
/// A landlord can read this without a wallet. It does not contain amounts from the statement.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Receipt {
    pub wallet: BytesN<32>,
    pub threshold_kes: u64,
    pub n_months: u32,
    pub first_month: u32,
    pub issuer_id: BytesN<32>,
    pub verified_at: u64,
}

#[contract]
pub struct IncomeProof;

fn require_admin(env: &Env) -> Result<Address, Error> {
    env.storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(Error::NotInitialized)
}

fn field_from_u64(env: &Env, value: u64) -> BytesN<32> {
    let mut raw = [0u8; 32];
    raw[24..32].copy_from_slice(&value.to_be_bytes());
    BytesN::from_array(env, &raw)
}

fn field_from_half(env: &Env, half: &[u8; 16]) -> BytesN<32> {
    let mut raw = [0u8; 32];
    raw[16..32].copy_from_slice(half);
    BytesN::from_array(env, &raw)
}

fn expected_public_inputs(
    env: &Env,
    wallet: &BytesN<32>,
    threshold_kes: u64,
    n_months: u32,
    first_month: u32,
    issuer_id: &BytesN<32>,
    nonce: &BytesN<32>,
    expiry: u64,
) -> Bytes {
    let wallet_bytes = wallet.to_array();
    let nonce_bytes = nonce.to_array();
    let mut wallet_hi = [0u8; 16];
    let mut wallet_lo = [0u8; 16];
    let mut nonce_hi = [0u8; 16];
    let mut nonce_lo = [0u8; 16];
    wallet_hi.copy_from_slice(&wallet_bytes[0..16]);
    wallet_lo.copy_from_slice(&wallet_bytes[16..32]);
    nonce_hi.copy_from_slice(&nonce_bytes[0..16]);
    nonce_lo.copy_from_slice(&nonce_bytes[16..32]);

    // Field order must match the Noir circuit public parameters.
    let fields = [
        field_from_half(env, &wallet_hi),
        field_from_half(env, &wallet_lo),
        field_from_u64(env, threshold_kes),
        field_from_u64(env, n_months as u64),
        field_from_u64(env, first_month as u64),
        issuer_id.clone(),
        field_from_half(env, &nonce_hi),
        field_from_half(env, &nonce_lo),
        field_from_u64(env, expiry),
    ];
    let mut out = Bytes::new(env);
    for field in fields {
        out.append(&Bytes::from(field));
    }
    out
}

#[contractimpl]
impl IncomeProof {
    pub fn init(env: Env, admin: Address, verifier: Address) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }
        // Only the admin may initialise the trusted list and verifier pointer.
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Verifier, &verifier);
        Ok(())
    }

    pub fn add_issuer(env: Env, issuer_id: BytesN<32>) -> Result<(), Error> {
        let admin = require_admin(&env)?;
        admin.require_auth();
        env.storage().persistent().set(&DataKey::Issuer(issuer_id), &true);
        Ok(())
    }

    pub fn remove_issuer(env: Env, issuer_id: BytesN<32>) -> Result<(), Error> {
        let admin = require_admin(&env)?;
        admin.require_auth();
        env.storage().persistent().remove(&DataKey::Issuer(issuer_id));
        Ok(())
    }

    pub fn is_trusted(env: Env, issuer_id: BytesN<32>) -> bool {
        env.storage()
            .persistent()
            .get(&DataKey::Issuer(issuer_id))
            .unwrap_or(false)
    }

    /// Free read of a stored receipt. Unknown nonces return None so a passport link can say "not found".
    pub fn get_receipt(env: Env, nonce: BytesN<32>) -> Option<Receipt> {
        env.storage().persistent().get(&DataKey::Receipt(nonce))
    }

    /// Verify a threshold proof and record the receipt.
    /// `expected_wallet` is the wallet the verifier asked about.
    pub fn verify(
        env: Env,
        expected_wallet: BytesN<32>,
        wallet: BytesN<32>,
        threshold_kes: u64,
        n_months: u32,
        first_month: u32,
        issuer_id: BytesN<32>,
        nonce: BytesN<32>,
        expiry: u64,
        proof: Bytes,
        public_inputs: Bytes,
    ) -> Result<VerifyResult, Error> {
        let verifier: Address = env
            .storage()
            .instance()
            .get(&DataKey::Verifier)
            .ok_or(Error::NotInitialized)?;

        // A proof bound to wallet A must not pass for wallet B.
        if wallet != expected_wallet {
            return Err(Error::WrongWallet);
        }

        // An untrusted issuer is rejected even if the cryptography is otherwise valid.
        let trusted: bool = env
            .storage()
            .persistent()
            .get(&DataKey::Issuer(issuer_id.clone()))
            .unwrap_or(false);
        if !trusted {
            return Err(Error::UntrustedIssuer);
        }

        // Ledger time is unix seconds on Stellar.
        if env.ledger().timestamp() > expiry {
            return Err(Error::Expired);
        }

        // A reused challenge nonce is a replay.
        if env.storage().persistent().has(&DataKey::Nonce(nonce.clone())) {
            return Err(Error::ReusedNonce);
        }

        // Public inputs must match the claimed wallet, threshold, months, issuer, nonce and expiry.
        let expected_inputs = expected_public_inputs(
            &env,
            &wallet,
            threshold_kes,
            n_months,
            first_month,
            &issuer_id,
            &nonce,
            expiry,
        );
        if public_inputs != expected_inputs {
            return Err(Error::BadPublicInputs);
        }

        // Ask the UltraHonk verifier to check the proof. A failure becomes ProofRejected.
        let mut args: Vec<soroban_sdk::Val> = Vec::new(&env);
        args.push_back(public_inputs.into_val(&env));
        args.push_back(proof.into_val(&env));
        let invoke = env.try_invoke_contract::<(), soroban_sdk::Error>(
            &verifier,
            &Symbol::new(&env, "verify_proof"),
            args,
        );
        if invoke.is_err() {
            return Err(Error::ProofRejected);
        }

        // Mark the nonce used only after the proof verifies.
        env.storage()
            .persistent()
            .set(&DataKey::Nonce(nonce.clone()), &true);
        // Persistent entries expire. Extend the nonce so a replay stays blocked.
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Nonce(nonce.clone()), RECEIPT_TTL_THRESHOLD, RECEIPT_TTL_EXTEND_TO);

        // Store the public receipt under the nonce so a passport link can read it later.
        let receipt = Receipt {
            wallet: wallet.clone(),
            threshold_kes,
            n_months,
            first_month,
            issuer_id: issuer_id.clone(),
            verified_at: env.ledger().timestamp(),
        };
        env.storage()
            .persistent()
            .set(&DataKey::Receipt(nonce.clone()), &receipt);
        // Same TTL rule as the nonce: a receipt that expires cannot be shown to a landlord.
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Receipt(nonce), RECEIPT_TTL_THRESHOLD, RECEIPT_TTL_EXTEND_TO);

        env.events().publish(
            (Symbol::new(&env, "verified"), wallet.clone()),
            (threshold_kes, n_months, issuer_id.clone()),
        );

        Ok(VerifyResult {
            pass: true,
            wallet,
            threshold_kes,
            n_months,
            issuer_id,
        })
    }
}

#[cfg(test)]
mod test;
