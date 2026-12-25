// Toy circuit for 25 Dec: prove knowledge of a private value that is not equal
// to a public value. This is not the income circuit. It only shows that a Noir
// UltraHonk proof can be checked on Stellar testnet.

fn main(secret: Field, public_value: pub Field) {
    // The gate later is "every month >= threshold". This toy check is only
    // "I know a secret different from the public value".
    assert(secret != public_value);
}

#[test]
fn accepts_distinct_values() {
    main(1, 2);
}

#[test(should_fail)]
fn rejects_equal_values() {
    main(1, 1);
}
