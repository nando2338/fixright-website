# fixright-website
FixRight Home Renovations LLC

**Estado del proyecto y qué falta:** [docs/ESTADO.md](docs/ESTADO.md). Si eres una IA, empieza por [AGENTS.md](AGENTS.md).

## AI reception (Luna and Toby)

The chat uses a server-side Netlify Function. Configure the secret `FIXRIGHT_OPENAI_API_KEY` in the production environment of the FixRight site, with Functions access. Never commit the value to GitHub, put it in browser code, or log it. Trigger a new production deploy after creating or rotating the key.

After deployment, test Luna in Spanish and Toby in English. Both should guide customers to the estimate request form without confirming appointments or quoting unverified prices. If AI is unavailable, the web estimate form remains available independently.
