// Income threshold circuit.
// Proves every one of N consecutive months is at least the threshold,
// without revealing the monthly amounts.
// Amounts are whole shillings. The issuer is simulated in this demo.

use poseidon::poseidon2::Poseidon2;
use std::ecdsa_secp256k1::verify_signature;

// Fixed capacity so the circuit size does not depend on N.
global MAX_MONTHS: u32 = 6;

fn main(
    // Private monthly incomes in whole shillings. Unused slots are zero.
    amounts: [u64; 6],
    // Private salts that hide each monthly amount inside its commitment.
    salts: [Field; 6],
    // Private month identifiers as YYYYMM, for example 202609.
    months: [u32; 6],
    // Issuer public key coordinates. Not a Stellar account key.
    pubkey_x: [u8; 32],
    pubkey_y: [u8; 32],
    // ECDSA secp256k1 signature over the Poseidon2 summary, low-s form.
    signature: [u8; 64],
    // Public wallet, split into two 128-bit halves so each half fits in a Field.
    wallet_0: pub Field,
    wallet_1: pub Field,
    // Public threshold in whole shillings.
    threshold: pub Field,
    // Public count of months in this claim. Must be 1..=6.
    n_months: pub Field,
    // Public first month as YYYYMM. Later months must follow consecutively.
    first_month: pub Field,
    // Public Poseidon2 digest of the issuer public key.
    issuer_id: pub Field,
    // Public challenge nonce, split like the wallet, so a proof cannot be lent.
    nonce_0: pub Field,
    nonce_1: pub Field,
    // Public expiry as a unix timestamp.
    expiry: pub Field,
) {
    let n = n_months as u32;
    // Reject empty claims and claims longer than the circuit capacity.
    assert(n >= 1);
    assert(n <= MAX_MONTHS);

    // The issuer id must match the private public key, so a proof cannot
    // name one issuer and verify against another key.
    let computed_issuer = issuer_digest(pubkey_x, pubkey_y);
    assert(computed_issuer == issuer_id);

    let mut expected_month = first_month as u32;
    let mut commitments: [Field; 6] = [0; 6];

    for i in 0..MAX_MONTHS {
        if (i as u32) < n {
            // Months must be consecutive calendar months starting at first_month.
            assert(months[i] == expected_month);
            // Whole-shilling income must meet the public threshold.
            // Compare as integers: Noir does not order Field values.
            assert(amounts[i] >= (threshold as u64));
            // Commit to month, amount and salt. The amount stays private.
            commitments[i] = month_commitment(months[i], amounts[i], salts[i]);
            expected_month = next_month(expected_month);
        } else {
            // Padding slots must be empty so a prover cannot hide extra months.
            assert(amounts[i] == 0);
            assert(months[i] == 0);
            assert(salts[i] == 0);
        }
    }

    // Bind wallet, nonce, expiry, threshold and commitments into one digest.
    let summary = summary_digest(
        n,
        wallet_0,
        wallet_1,
        nonce_0,
        nonce_1,
        expiry,
        threshold,
        first_month,
        commitments,
    );
    let message_hash = summary.to_be_bytes::<32>();

    // The simulated issuer must have signed this exact summary.
    let valid = verify_signature(pubkey_x, pubkey_y, signature, message_hash);
    assert(valid);
}

// Split a 32-byte key half into a Field. 16 bytes always fits in BN254.
fn half_to_field(bytes: [u8; 16]) -> Field {
    let mut value: Field = 0;
    for i in 0..16 {
        value = value * 256 + (bytes[i] as Field);
    }
    value
}

fn issuer_digest(pubkey_x: [u8; 32], pubkey_y: [u8; 32]) -> Field {
    let mut x_hi: [u8; 16] = [0; 16];
    let mut x_lo: [u8; 16] = [0; 16];
    let mut y_hi: [u8; 16] = [0; 16];
    let mut y_lo: [u8; 16] = [0; 16];
    for i in 0..16 {
        x_hi[i] = pubkey_x[i];
        x_lo[i] = pubkey_x[i + 16];
        y_hi[i] = pubkey_y[i];
        y_lo[i] = pubkey_y[i + 16];
    }
    let inputs: [Field; 4] = [
        half_to_field(x_hi),
        half_to_field(x_lo),
        half_to_field(y_hi),
        half_to_field(y_lo),
    ];
    Poseidon2::hash(inputs, 4)
}

fn month_commitment(month: u32, amount: u64, salt: Field) -> Field {
    let inputs: [Field; 3] = [month as Field, amount as Field, salt];
    Poseidon2::hash(inputs, 3)
}

fn next_month(yyyymm: u32) -> u32 {
    let year = yyyymm / 100;
    let month = yyyymm % 100;
    // December rolls into January of the next year.
    if month == 12 {
        (year + 1) * 100 + 1
    } else {
        year * 100 + month + 1
    }
}

fn summary_digest(
    n: u32,
    wallet_0: Field,
    wallet_1: Field,
    nonce_0: Field,
    nonce_1: Field,
    expiry: Field,
    threshold: Field,
    first_month: Field,
    commitments: [Field; 6],
) -> Field {
    let mut inputs: [Field; 32] = [0; 32];
    // Domain tag so this digest cannot be reused as a month commitment.
    inputs[0] = 0x6b697061746f; // "kipato" as bytes, truncated into a Field
    inputs[1] = n as Field;
    inputs[2] = wallet_0;
    inputs[3] = wallet_1;
    inputs[4] = nonce_0;
    inputs[5] = nonce_1;
    inputs[6] = expiry;
    inputs[7] = threshold;
    inputs[8] = first_month;
    for i in 0..6 {
        inputs[9 + i] = commitments[i];
    }
    // Length is 9 header fields plus MAX_MONTHS commitments, including zero padding.
    Poseidon2::hash(inputs, 15)
}

#[test]
fn next_month_rolls_the_year() {
    assert(next_month(202611) == 202612);
    assert(next_month(202612) == 202701);
}

#[test]
fn half_to_field_is_big_endian() {
    let mut bytes: [u8; 16] = [0; 16];
    bytes[15] = 7;
    assert(half_to_field(bytes) == 7);
}
