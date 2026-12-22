# Licensing

**State: off.** `config/product.json` has `licensing.enabled: false`. Nothing is locked, and Settings says so. The client side is written and tested against a stand-in server in memory. **There is no server, no payment link and no real licence.** Do not sell with it before a real server was tested end to end.

## Design

The product asks one question: `license.status()` gives `{state, usable}`. Rules live in `node/license/index.js`. The server is reached through `provider-http.js`, the only file that changes if the seller changes.

The server signs a token. The package contains only the public key.

```
token   = base64url(JSON) + "." + base64url(signature)      ECDSA P-256, SHA-256, DER
payload = { v: 1, license, plan: "trial" | "subscription" | "lifetime",
            device, issued, refresh, expires | null }        times in ms
```

P-256 is used because the Node in After Effects 2020 cannot check Ed25519.

| State | Usable | Meaning |
|---|---|---|
| `off` | yes | Licensing is not set up |
| `none` | no | No valid token on this device |
| `trial`, `active` | yes | Valid |
| `grace` | yes | Refresh is due, but the server was not reached. 14 days |
| `offline`, `expired`, `clock` | no | Grace ended, plan ended, or the clock was moved back |

When not usable, only the assistant is locked. The library and quick tools stay available. This is a product decision that can still change.

## Server contract

HTTPS, `POST`, JSON. 200 is success. A 4xx reply with `{error}` is a final refusal. Everything else counts as offline.

| Path | Body | Reply |
|---|---|---|
| `/activate` | `{key, device, name}` | `{token}`; refuse when the device limit is reached |
| `/trial` | `{device}` | `{token}`; once per device |
| `/validate` | `{token, device}` | `{token}` renewed, or refusal when revoked |
| `/devices` | `{token, device}` | List of activations |
| `/deactivate` | `{token, device}` | `{}` |

`device` is a one-way hash. `name` is only the platform.

## Which seller

Prices read in December 2026. Check again before deciding.

| | Fee | Licence keys | Notes |
|---|---|---|---|
| Lemon Squeezy | 5% + 50¢ | Yes | **Do not adopt.** No new sign-ups, closes 31 March 2027 |
| Gumroad | 10% + 50¢ direct, 30% through Discover | Not verified | Merchant of record. Simplest start |
| Paddle | 5% + 50¢ | None found in the pages read | Merchant of record. Needs our own licence server |

**Recommendation:** Paddle with a small licence server of our own, because activation, devices and offline use then stay under our control. Gumroad is quicker if its key API covers device limits; confirm that first. Both need an account, which only the owner can open.

## Turn it on

1. Choose the seller and open the account.
2. Create a P-256 key pair on the server. The private key never enters this repository.
3. Build the five endpoints and connect the seller's webhooks: purchase, refund, cancellation.
4. Fill in `server`, `publicKey` and `buyUrl`, set `enabled`.
5. Test a real purchase, activation, device limit, refund, offline use and After Effects 2020.

A local check can always be removed by a determined person. The aim is to be fair and simple for customers.
