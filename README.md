# Licht Kreis — GitHub Pages site

A static, dependency-light landing page for the `Licht-Kreis` GitHub organization.

## Publish

1. Create a repository owned by the **Licht-Kreis** organization named exactly `licht-kreis.github.io` (all lowercase).
2. Upload the contents of this folder to the repository root. Keep `.well-known/` as a root-level directory.
3. In **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/(root)`, then save.
4. When the deployment finishes, visit `https://licht-kreis.github.io`.

The organization site repository name is reserved for this purpose. You do not need to buy a domain to use this GitHub Pages hostname.

## Bluesky domain-handle verification

GitHub Pages can serve the HTTP verification file for Bluesky. The file must contain the DID of the *specific Bluesky account* claiming the handle, as plain text.

1. Sign in to the Bluesky account you want to change.
2. Open **Settings → Account → Handle → I have my own domain**.
3. Enter `licht-kreis.github.io` as the domain. Bluesky will show the account's DID and verification instructions. Copy the DID (it begins `did:plc:` or `did:web:`).
4. Replace the contents of `.well-known/atproto-did` in this repository with that DID only. No quotes, labels, HTML, or extra text. Commit and push.
5. Wait for GitHub Pages to deploy, then confirm this URL returns the exact DID as plain text:
   `https://licht-kreis.github.io/.well-known/atproto-did`
6. Return to Bluesky and press **Verify**. The handle should become `licht-kreis.github.io`.

**Important:** one hostname can only resolve to one Bluesky DID at a time. If you use `licht-kreis.github.io` as the handle for one account, you cannot use the exact same handle for the other account. The other account needs a distinct domain/subdomain you control, or can keep its `*.bsky.social` handle. The same organization website can still link to both profiles.

The `.well-known/atproto-did` file in this starter is intentionally a placeholder. Replace it with the real DID before attempting verification. Do not publish a placeholder as if it were a valid identity proof.

## Customize

- `index.html`: page copy and social destinations.
- `style.css`: visual system, XMB-inspired ambient waves, responsive layout and transitions.
- `script.js`: reveal animations, active navigation and subtle card tilt.
- `licht-kreis-mark.svg`: the supplied organization logo, preserved as provided.

All external social links open in a new tab. The page respects `prefers-reduced-motion`.
