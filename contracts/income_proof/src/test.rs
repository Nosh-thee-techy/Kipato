#![cfg(test)]

use super::*;
use soroban_sdk::{contract, contractimpl, testutils::Address as _, testutils::Ledger, Address, Bytes, BytesN, Env};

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

fn setup() -> (Env, IncomeProofClient<'static>, BytesN<32>, BytesN<32>, Bytes) {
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
    (env, client, wallet, nonce, public_inputs)
}

fn good_proof(env: &Env) -> Bytes {
    Bytes::from_array(env, &[1u8; 8])
}

#[test]
fn accepts_a_valid_claim() {
    let (env, client, wallet, nonce, public_inputs) = setup();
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
    let (env, client, wallet, nonce, public_inputs) = setup();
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
    let (env, client, wallet, nonce, public_inputs) = setup();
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
    let (env, client, wallet, nonce, public_inputs) = setup();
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
    let (env, client, wallet, nonce, public_inputs) = setup();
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
    let (env, client, wallet, nonce, mut public_inputs) = setup();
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
    let (env, client, wallet, nonce, public_inputs) = setup();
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
