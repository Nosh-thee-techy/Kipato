// Helper circuit: Poseidon2 over a padded field list.
// The issuer and prover use this so JS hashes match the income circuit.
// `len` is the real input length. Unused slots must be zero.
// The digest is a public return value so a caller can hash without knowing it first.

use poseidon::poseidon2::Poseidon2;

fn main(inputs: [Field; 32], len: u32) -> pub Field {
    // Hash only the declared prefix so padding cannot change the digest.
    Poseidon2::hash(inputs, len)
}

#[test]
fn hashes_the_stdlib_vector() {
    // Same vector as Noir 1.0 Poseidon2Hasher: inputs 1..5.
    let mut inputs = [0; 32];
    inputs[0] = 1;
    inputs[1] = 2;
    inputs[2] = 3;
    inputs[3] = 4;
    inputs[4] = 5;
    let digest = main(inputs, 5);
    assert(digest == 0x2247be7014a54d17342a7ef677f58d28877780d203860396967f5d0a18d259db);
}
