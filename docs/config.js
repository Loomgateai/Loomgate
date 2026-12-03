/* =====================================================================
   SITE SETTINGS
   The published copy of this file is docs/config.js. Edit that one, commit,
   and the site picks it up. No rebuild is needed, and "npm run build" never
   overwrites it. Lines left empty ('') are safe.
   Never put a secret in this file: every visitor can read it.
   ===================================================================== */
window.SITE_CONFIG = {

  /* ---- Name ---------------------------------------------------------- */
  brand: 'Loomgate',
  product: 'Loomgate OS',
  year: '2026',

  /* ---- Contact form: fill in at least one -----------------------------
     1) formEndpoint : an address that receives the form (Formspree or
                       similar). Messages are sent straight from the site.
     2) contactEmail : without formEndpoint, the form opens the visitor's
                       email app with a draft to this address.
     While both are empty, the Contact page prepares a post on X: the visitor
     writes the message and sends it from their own X account. */
  formEndpoint: '',          // 'https://formspree.io/f/xxxxxxx'
  contactEmail: '',          // 'hello@your-domain.com'

  /* ---- Social links -------------------------------------------------- */
  xUrl: 'https://x.com/LoomgateAI',
  githubUrl: 'https://github.com/Loomgateai/Loomgate',             // 'https://github.com/owner/repo'  (empty = the icon opens the contract code on the site)

  /* ---- Network --------------------------------------------------------
     mainnetRpc     : your own provider address (optional), tried first. Used
                      only by the network status card; transactions always go
                      through the visitor's wallet.
     liveBackups    : true = if Robinhood's official address does not answer,
                      the status card tries the public PublicNode and then
                      dRPC endpoints. false = never use backups. */
  mainnetRpc: '',
  liveBackups: true,

  /* ---- Connect wallet window -----------------------------------------
     A Project ID from https://dashboard.reown.com turns on the “Connect
     wallet” window, which links wallet apps through WalletConnect. In that
     dashboard, add your domain to the project’s allowed domains. The ID is
     public by design. While it is empty, only the browser’s own wallet is used. */
  walletConnectProjectId: 'cfffddc752ae67f4b88fc74f35f8978f',

  /* ---- Community (posts, images, videos, messages) ---------------------
     Both values come from your Supabase project: Project Settings → API.
     supabaseUrl     : the Project URL, e.g. 'https://abcdefgh.supabase.co'
     supabaseAnonKey : the "anon public" key (or the new "publishable" key).
     supabaseFunction: the name of the Edge Function holding
                       supabase/functions/community/index.ts.
                       It is public by design. NEVER put the service_role or
                       secret key here.
     While either is empty, the Community page shows "Coming soon".
     Setup steps: supabase/README.md in the repository. */
  supabaseUrl: 'https://huydqsrfyqwholgvrdyw.supabase.co',
  supabaseAnonKey: 'sb_publishable_Mt_V-4R9zps2KEhQxx-mgg_V6GiMIRP',
  supabaseFunction: 'quick-service',   // the name of the server function you deployed (Edge Functions page)

  /* ---- Operator details (shown on the legal pages) ---------------------
     Legal pages are marked "Draft" while companyName is empty, or while
     formEndpoint and contactEmail are both empty. */
  companyName: '',           // 'Your Company Name'
  companyAddress: '',        // 'Street, City, Country'
  jurisdiction: 'the Republic of Indonesia',   // shown on the Terms page

  /* ---- Providers that process data (Sub-processors page) ---------------
     List EVERY provider you really use. Examples (remove the // in front and
     adjust them): */
  subprocessors: [
    { name: 'GitHub (GitHub Pages)', purpose: 'Website hosting', location: 'United States and other countries' },
    { name: 'Reown', purpose: 'The Connect wallet window, only if you use it', location: 'Europe and other countries' },
    // { name: 'Formspree', purpose: 'Contact form delivery', location: 'United States' },
  ],

  /* ---- Official logos of other brands (optional, see logos/README.txt) */
  logos: [],                 // ['mcp-client.png']

  /* ---- Verified payee directory (shown in the app's Payees tab) -------
     Only list a provider after checking its address through a second
     channel, such as its own website and a signed message. Leave it empty
     until then. Example (remove the // to use it):
     { name: 'Data API', category: 'Data', address: '0x…', url: 'https://…' } */
  verifiedPayees: [
  ]
};
