#![cfg(test)]

use super::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::storage::Persistent as _,
    testutils::Address as _,
    testutils::Ledger,
    Address, Bytes, BytesN, Env,
};

#[contract]
struct MockVerifier;

#[contractimpl]
impl MockVerifier {
    pub fn verify_proof(_env: Env, _public_inputs: Bytes, proof_bytes: Bytes) {
        // A proof whose first byte is 0xff is treated as invalid.
        if proof_bytes.len() == 0 || proof_bytes.get(0).unwrap() == 0xff {
            panic!("bad proof");
        }
    }
}

fn setup() -> (Env, IncomeProofClient<'static>, Address, BytesN<32>, BytesN<32>, Bytes) {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|ledger| ledger.timestamp = 1_700_000_000);

    let admin = Address::generate(&env);
    let verifier_id = env.register(MockVerifier, ());
    let contract_id = env.register(IncomeProof, ());
    let client = IncomeProofClient::new(&env, &contract_id);
    client.init(&admin, &verifier_id);

    let issuer = BytesN::from_array(&env, &[7u8; 32]);
    client.add_issuer(&issuer);

    let wallet = BytesN::from_array(&env, &[0x11u8; 32]);
    let nonce = BytesN::from_array(&env, &[0x22u8; 32]);
    let public_inputs = expected_public_inputs(
        &env,
        &wallet,
        45_000,
        3,
        202_609,
        &issuer,
        &nonce,
        1_800_000_000,
    );
    (env, client, contract_id, wallet, nonce, public_inputs)
}

fn good_proof(env: &Env) -> Bytes {
    Bytes::from_array(env, &[1u8; 8])
}

#[test]
fn accepts_a_valid_claim() {
    let (env, client, _contract_id, wallet, nonce, public_inputs) = setup();
    let issuer = BytesN::from_array(&env, &[7u8; 32]);
    let result = client.verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &issuer,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    assert!(result.pass);
}

#[test]
fn rejects_untrusted_issuer() {
    let (env, client, _contract_id, wallet, nonce, public_inputs) = setup();
    let stranger = BytesN::from_array(&env, &[9u8; 32]);
    let err = client.try_verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &stranger,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    assert_eq!(err, Err(Ok(Error::UntrustedIssuer)));
}

#[test]
fn rejects_expired_proof() {
    let (env, client, _contract_id, wallet, nonce, public_inputs) = setup();
    env.ledger().with_mut(|ledger| ledger.timestamp = 1_900_000_000);
    let issuer = BytesN::from_array(&env, &[7u8; 32]);
    let err = client.try_verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &issuer,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    assert_eq!(err, Err(Ok(Error::Expired)));
}

#[test]
fn rejects_wrong_wallet() {
    let (env, client, _contract_id, wallet, nonce, public_inputs) = setup();
    let other = BytesN::from_array(&env, &[0x33u8; 32]);
    let issuer = BytesN::from_array(&env, &[7u8; 32]);
    let err = client.try_verify(
        &other,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &issuer,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    assert_eq!(err, Err(Ok(Error::WrongWallet)));
}

#[test]
fn rejects_reused_nonce() {
    let (env, client, _contract_id, wallet, nonce, public_inputs) = setup();
    let issuer = BytesN::from_array(&env, &[7u8; 32]);
    client.verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &issuer,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    let err = client.try_verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &issuer,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    assert_eq!(err, Err(Ok(Error::ReusedNonce)));
}

#[test]
fn rejects_mismatched_public_inputs() {
    let (env, client, _contract_id, wallet, nonce, mut public_inputs) = setup();
    let issuer = BytesN::from_array(&env, &[7u8; 32]);
    // Flip one byte so the claimed public inputs no longer match the circuit encoding.
    public_inputs.set(0, 0xff);
    let err = client.try_verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &issuer,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    assert_eq!(err, Err(Ok(Error::BadPublicInputs)));
}

#[test]
fn rejects_bad_proof() {
    let (env, client, _contract_id, wallet, nonce, public_inputs) = setup();
    let issuer = BytesN::from_array(&env, &[7u8; 32]);
    let bad = Bytes::from_array(&env, &[0xffu8; 8]);
    let err = client.try_verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &issuer,
        &nonce,
        &1_800_000_000,
        &bad,
        &public_inputs,
    );
    assert_eq!(err, Err(Ok(Error::ProofRejected)));
}

#[test]
fn stores_a_receipt_after_a_pass() {
    let (env, client, _contract_id, wallet, nonce, public_inputs) = setup();
    let issuer = BytesN::from_array(&env, &[7u8; 32]);
    client.verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &issuer,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    let receipt = client.get_receipt(&nonce).expect("receipt");
    assert_eq!(receipt.wallet, wallet);
    assert_eq!(receipt.threshold_kes, 45_000);
    assert_eq!(receipt.n_months, 3);
    assert_eq!(receipt.first_month, 202_609);
    assert_eq!(receipt.issuer_id, issuer);
    assert_eq!(receipt.verified_at, 1_700_000_000);
}

#[test]
fn unknown_nonce_has_no_receipt() {
    let (_env, client, _contract_id, _wallet, nonce, _public_inputs) = setup();
    // A landlord opening a made-up link must not see a tick.
    assert!(client.get_receipt(&nonce).is_none());
}

#[test]
fn rejected_checks_leave_no_receipt() {
    let (env, client, _contract_id, wallet, nonce, public_inputs) = setup();
    let stranger = BytesN::from_array(&env, &[9u8; 32]);
    let _ = client.try_verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &stranger,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    assert!(client.get_receipt(&nonce).is_none());

    env.ledger().with_mut(|ledger| ledger.timestamp = 1_900_000_000);
    let issuer = BytesN::from_array(&env, &[7u8; 32]);
    let _ = client.try_verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &issuer,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    assert!(client.get_receipt(&nonce).is_none());
}

#[test]
fn extends_receipt_and_nonce_ttl() {
    let (env, client, contract_id, wallet, nonce, public_inputs) = setup();
    let issuer = BytesN::from_array(&env, &[7u8; 32]);
    client.verify(
        &wallet,
        &wallet,
        &45_000,
        &3,
        &202_609,
        &issuer,
        &nonce,
        &1_800_000_000,
        &good_proof(&env),
        &public_inputs,
    );
    env.as_contract(&contract_id, || {
        let receipt_ttl = env.storage().persistent().get_ttl(&DataKey::Receipt(nonce.clone()));
        let nonce_ttl = env.storage().persistent().get_ttl(&DataKey::Nonce(nonce.clone()));
        // Both entries must outlive the default persistent TTL or the passport disappears.
        assert!(receipt_ttl >= RECEIPT_TTL_THRESHOLD);
        assert!(nonce_ttl >= RECEIPT_TTL_THRESHOLD);
    });
}
