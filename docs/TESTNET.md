# Testnet record

Written only after the transactions existed. Testnet only.

## 27 Dec 2026: x402 USDC check fees

The agent account received Circle faucet USDC on Stellar testnet. A paid screening then settled two `/v1/check` fees. Each payment moved `0.01` USDC from the agent to the payee. Brian failed before a proof existed, so that check was unpaid.

| Item | Value |
| --- | --- |
| Network | Stellar testnet |
| Agent | `GDS36N3INXOAHOTDVUQGOR5IQRDPFXZ6L66UEOIVAJDJP6LBK5V3MO5X` |
| Payee | `GAGWJNW2K4R5TQHCEHJDRE3QZ7CGMBI5Y4IDEDVAODHTOZAMC74AZX2J` |
| USDC issuer | `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` |
| USDC contract | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Fee | `0.01` USDC per paid check |
| First payment tx | `c66a4a264849e76de1e6c0ddf1c5a9c1072092cd7cb4afaff44ce0a39180caed` |
| First payment ledger | `6468341` |
| Second payment tx | `0e1d7c4163bcc5ad2a1359b33a6c86a33d295ad3a5dcd561f080eeed40073cea` |
| Second payment ledger | `6468344` |
| Agent USDC after the run | `19.98` |
| Payee USDC after the run | `0.02` |

Horizon confirmed both transactions as successful USDC transfers from the agent to the payee.

Explorer:

- [first payment](https://testnet.sorobanscan.com/transactions/c66a4a264849e76de1e6c0ddf1c5a9c1072092cd7cb4afaff44ce0a39180caed)
- [second payment](https://testnet.sorobanscan.com/transactions/0e1d7c4163bcc5ad2a1359b33a6c86a33d295ad3a5dcd561f080eeed40073cea)
- [first payment on Horizon](https://horizon-testnet.stellar.org/transactions/c66a4a264849e76de1e6c0ddf1c5a9c1072092cd7cb4afaff44ce0a39180caed)
- [second payment on Horizon](https://horizon-testnet.stellar.org/transactions/0e1d7c4163bcc5ad2a1359b33a6c86a33d295ad3a5dcd561f080eeed40073cea)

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

- [valid proof](https://testnet.sorobanscan.com/transactions/5884dfb0b03e456e9802b6cc1b014ecc78af02dfd65b6b82eace5b7a8d03aa8c)
- [contract](https://lab.stellar.org/r/testnet/contract/CDTXK3AIOZDDWTW6VOJJTZFOETNBHC6PPOTOVDHY7TVA4KHEW55OU43H)

## 26 Dec 2026: income-proof receipts

The income-proof contract was redeployed so a successful verify stores a public receipt. The 25 Dec contract is superseded.

| Item | Value |
| --- | --- |
| Network | Stellar testnet |
| Income verifier (unchanged) | `CDJ344AB6IEBUUWVW5MQR6HYSY26SY7QQ3CYFHFPPS7IHONOWKRKWFIT` |
| Income-proof WASM upload tx | `a81a88a4fac7052bd34dbe1e19182078aa081ac1207ef767354b6ca64b7dc5d5` |
| Income-proof deploy tx | `2d20a2c92b8ac41bdcea60e00af77e4d5c67b42cff2ff959687aa7dab9abc4ca` |
| Income-proof contract | `CDPRHAI32ZF2D5HRKKXWYU3BRYAJPN45OSL6FWHCXZW5NM75WYLTM6ME` |
| Init tx | `187de616ab00788dfa2a50a8c4a3bc3aa5c99c523d0b4d37132528f2139a5d42` |
| Add issuer tx | `92e4cc9fdf757cc058bb8c85520f05fc139d1b9a719265df0c841c1a30667769` |
| Fresh Chebet pass tx | `f1598503460776708a7e9540e68eac2ad3913b123a9651be8d91e679f2bb2868` |
| Receipt nonce | `5a708a389e30be9669897fdbae9c446ba4505eb6b493ca7a3075e108c3ec0c07` |
| Demo Chebet pass tx | `af7afb704849d3e7c27040b479ca9b5983a7d9ee7128e36f662fe01d2c9a7954` |
| Demo Amina pass tx | `82ab2db597ad23d46ed337c062de836b8f810fbe1465ce43917a85904a4f694a` |
| Wanjiru passport tx | `d9fd8128e501c285a42fe935e2c6f91b745a26c6a1fcf750cf4c547a1cab5929` |
| Wanjiru passport nonce | `e14a5b8e10085e6aca556092ae278977868c1ee19a75a18ea31bf86846566609` |
| Superseded income-proof contract | `CADPCX247LOXNLQCUHSINDASBFVGIAEUZP2KCWPLXTSRRTDCUAPUNVKS` |

`get_receipt` on the first nonce returned threshold 45000, 3 months, first month 202609, and the simulated issuer id. The Wanjiru passport receipt returned threshold 30000 for 3 months of sales-only income.

Explorer:

- [new income-proof contract](https://lab.stellar.org/r/testnet/contract/CDPRHAI32ZF2D5HRKKXWYU3BRYAJPN45OSL6FWHCXZW5NM75WYLTM6ME)
- [fresh Chebet pass](https://testnet.sorobanscan.com/transactions/f1598503460776708a7e9540e68eac2ad3913b123a9651be8d91e679f2bb2868)
- [Wanjiru passport pass](https://testnet.sorobanscan.com/transactions/d9fd8128e501c285a42fe935e2c6f91b745a26c6a1fcf750cf4c547a1cab5929)
- [public passport](http://127.0.0.1:5173/p/e14a5b8e10085e6aca556092ae278977868c1ee19a75a18ea31bf86846566609?tx=d9fd8128e501c285a42fe935e2c6f91b745a26c6a1fcf750cf4c547a1cab5929)

## 25 Dec 2026: income proof

The income circuit, UltraHonk verifier, and income-proof contract were deployed and checked on testnet the same day.

| Item | Value |
| --- | --- |
| Network | Stellar testnet |
| Income circuit | `circuits/income` |
| Proof size | 8768 bytes |
| VK size | 1888 bytes |
| Public inputs | 9 fields (288 bytes) |
| Local ZK prove | about 18 seconds on this machine, WASM Barretenberg |
| Deployer public key | `GDK6LLAU64PZIYLKCN3GJJTYSJ7GVML77QDF7OBJUAVCQ5RW464MTEAS` |
| Admin public key | `GDE2GGNFUCR22P6Q2KMU4ZY25BLGP6SO3Z4UERKVTQL5XPYO6BRY3BZ2` |
| Income verifier | `CDJ344AB6IEBUUWVW5MQR6HYSY26SY7QQ3CYFHFPPS7IHONOWKRKWFIT` |
| Income verifier deploy tx | `77ffd43458297d591e6cfac3e69aac63239b202b4c882d025250875e2d8d8166` |
| Income-proof WASM upload tx | `e20b882d1e57eb540c73a30c3e43e03bbf44a08e55fab01fc66974ec4a7312ee` |
| Income-proof deploy tx | `3e60dbf7e98c469ad8cb80d1f5eea2166151e5e539753e90844259acd462f7ce` |
| Income-proof contract | `CADPCX247LOXNLQCUHSINDASBFVGIAEUZP2KCWPLXTSRRTDCUAPUNVKS` |
| Init tx | `d8184a3e596f2a4cf8905ad3a8c6657e2dac2c098c037335c12d1fca296b8c57` |
| Add issuer tx | `d1953fdff057899285f5f68faaa94054fb884f293a7bc70b94989a5f0407cf20` |
| Chebet pass tx | `fc1b7df8d0636b18dead6d92ac06d5021be623bb49df7a4fb0db7c23ff4386bb` |
| Amina pass tx | `d302744405103ae9bea46550dd6ae330352c820342ca18de5b8b19ed18b238cd` |
| Demo Chebet pass tx | `6be309d3ab8e8e6b84049ec3ebdf4aa4ad8af42efdfa495efef59e11812fdcef` |
| Demo Amina pass tx | `615056795d0793a548ab9677badd6d94eed4dde04af9907e675422e339769331` |

A reused nonce was rejected on-chain with contract error `#4`. A wrong wallet was rejected with contract error `#6`. Brian's sample could not produce a proof: the circuit rejected a month below the threshold.

The verifier WASM was already on the ledger from the toy deploy, so this income verifier deploy did not upload it again.

The x402 payment hashes from 27 Dec 2026 are listed in the section above.

Explorer:

- [income verifier](https://lab.stellar.org/r/testnet/contract/CDJ344AB6IEBUUWVW5MQR6HYSY26SY7QQ3CYFHFPPS7IHONOWKRKWFIT)
- [income-proof contract](https://lab.stellar.org/r/testnet/contract/CADPCX247LOXNLQCUHSINDASBFVGIAEUZP2KCWPLXTSRRTDCUAPUNVKS)
- [Chebet pass](https://testnet.sorobanscan.com/transactions/fc1b7df8d0636b18dead6d92ac06d5021be623bb49df7a4fb0db7c23ff4386bb)
- [Amina pass](https://testnet.sorobanscan.com/transactions/d302744405103ae9bea46550dd6ae330352c820342ca18de5b8b19ed18b238cd)
