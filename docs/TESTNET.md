# Testnet record

Written only after the transactions existed. Testnet only.

## 25 Dec 2026: toy UltraHonk verifier

This is the Nethermind verifier deployed with the **toy** circuit key. It is not the income-proof contract.

| Item | Value |
| --- | --- |
| Network | Stellar testnet |
| Verifier | Nethermind `rs-soroban-ultrahonk` `ultrahonk_soroban_verifier-v0.2.0-beta.1` |
| Flavour | `1` (ZK, `bb` target `evm`) |
| Toy circuit | `circuits/toy` |
| Proof size | 4544 bytes |
| VK size | 1888 bytes |
| Public inputs | 1 field (32 bytes) |
| Deployer public key | `GCOSL2LQTWSF7L3KE6DIF3QXBEU6SLHNTIG2R47OWEN4MCZHJDAM6MVX` |
| WASM upload tx | `eac5c16d08652d2c825c20801aa831cd3620ddf6e53fd5d5b9d1a140bef897a5` |
| Deploy tx | `ef3907240ce98160a0094d02963cf991681795503f9d29f789df08ecb79bbc3d` |
| Contract ID | `CDTXK3AIOZDDWTW6VOJJTZFOETNBHC6PPOTOVDHY7TVA4KHEW55OU43H` |
| Valid proof tx | `5884dfb0b03e456e9802b6cc1b014ecc78af02dfd65b6b82eace5b7a8d03aa8c` |

A tampered proof was rejected in simulation with contract error `#9204`. That rejection was not submitted as a successful transaction.

Native Barretenberg 6.1.0 crashes on this machine with an illegal instruction. The toy proof was produced with `@aztec-foundation/bb.js` 6.1.0 using the WASM backend, after `nargo execute` in WSL.

Explorer:

- [valid proof](https://stellar.expert/explorer/testnet/tx/5884dfb0b03e456e9802b6cc1b014ecc78af02dfd65b6b82eace5b7a8d03aa8c)
- [contract](https://lab.stellar.org/r/testnet/contract/CDTXK3AIOZDDWTW6VOJJTZFOETNBHC6PPOTOVDHY7TVA4KHEW55OU43H)

The income-proof contract ID is not written here because that contract is not deployed yet.
