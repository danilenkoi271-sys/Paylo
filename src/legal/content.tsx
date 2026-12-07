import type { ReactNode } from "react";
import { LEGAL } from "./config";

export interface Section { title: string; body: ReactNode }
const P = ({ children }: { children: ReactNode }) => <p>{children}</p>;
const L = ({ items }: { items: ReactNode[] }) => <ul>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>;
const { product: N, operator, contactEmail } = LEGAL;

export const TERMS: Section[] = [
  { title: "1. Who we are and what these terms cover", body: <>
    <P>These Terms of Service (the "Terms") are a binding agreement between you and {operator} ("{N}", "we", "us"). They govern your access to and use of the {N} website, merchant dashboard, hosted checkout pages and APIs (together, the "Service").</P>
    <P>If you use the Service on behalf of a business, you confirm that you are authorised to bind that business. If you do not agree to these Terms, do not use the Service.</P>
    <P>Two kinds of people use {N}: <b>Merchants</b>, who create an account to accept payments, and <b>Customers</b>, who pay a Merchant through a {N} checkout page. Sections that apply to only one of them say so.</P>
  </> },
  { title: "2. What the Service is, and is not", body: <>
    <P>{N} is a hosted checkout and payment-detection tool for payments made in SOL on the Solana network. A Merchant gives us their own Solana wallet address. When a Customer pays, the funds go directly from the Customer's wallet to the Merchant's wallet. {N} is <b>non-custodial</b>: we never hold, control, transmit or have access to Customer or Merchant funds, private keys or seed phrases.</P>
    <P>{N} is not a bank, money transmitter, payment institution, exchange, broker, custodian or financial adviser, and does not provide legal, tax or investment advice. We are not a party to the sale between a Merchant and a Customer.</P>
  </> },
  { title: "3. Eligibility and accounts (Merchants)", body: <>
    <L items={[
      "You must be at least 18 years old and legally able to enter into contracts.",
      "You must provide accurate information and keep it up to date, including your receiving wallet address. You are solely responsible for entering the correct address. A payment sent to an address you entered is final.",
      "You are responsible for everything that happens under your account and API key. The API key is shown once and we store only a hash of it; keep it secret, store it only in server-side code or secrets, and never in a browser, public repository or shared document. If you think it has been exposed, create a new key immediately.",
      "We do not currently require identity documents (no KYC) to create an account. We may introduce identity or business verification, or restrict or refuse service, where the law requires it or where we reasonably suspect misuse.",
      "You must not use the Service if you are located in, or ordinarily resident in, a country or territory subject to comprehensive sanctions, or if you are on a sanctions or restricted-party list.",
    ]} />
  </> },
  { title: "4. How payments work", body: <>
    <L items={[
      <>When a Customer starts a payment, we convert the fiat price to SOL using a market price from a third-party price source and <b>lock</b> that amount for a limited time (currently 15 minutes). We round the amount up and add a small unique number of extra digits so that concurrent payments to the same address can be told apart.</>,
      <>The Customer must send <b>exactly</b> the displayed amount, all digits, to the displayed address, before the lock expires. Network fees are paid by the sender, in addition to the amount.</>,
      <>A payment is detected only when the Customer presses "I have paid" on the checkout page, and we then check the blockchain once. If the payment has not yet been confirmed on-chain, the check will not find it and the Customer may press the button again after a short wait. We do not monitor addresses in the background.</>,
      <>We mark an invoice as paid when we find a finalised transfer to the Merchant's address for the locked amount. If a Customer sends slightly more than the locked amount (currently up to about US$0.10 more) we may accept it, but only when that invoice is the only open invoice on that address at that moment. Amounts below the locked amount are never accepted, and we do not credit, split, refund or reassign underpayments, overpayments beyond the tolerance, late payments, or payments sent to the wrong address or on the wrong network.</>,
      <>Blockchain transactions are <b>irreversible</b>. Neither we nor anyone else can cancel, reverse or recover a transaction once it is sent.</>,
      <>Detection depends on third-party infrastructure (blockchain nodes and data providers) that can be slow, rate-limited or unavailable. We do not guarantee that any payment will be detected, or detected within any particular time.</>,
    ]} />
  </> },
  { title: "5. Merchant obligations to their Customers", body: <>
    <P>Because the Customer's experience runs through {N}, each Merchant agrees to do the following, and to keep doing it for as long as they use the Service:</P>
    <L items={[
      <><b>Disclose {N}.</b> Tell Customers clearly, before they pay, that the payment is processed through {N} (a third-party hosted checkout), that they will be taken to a {N} page to pay, and that payment is made in cryptocurrency (SOL) directly to the Merchant's wallet.</>,
      <><b>Link to our policies.</b> Make the {N} Terms of Service and Privacy Policy available to Customers (for example by linking them in your checkout, footer or order confirmation), and tell Customers that {N} processes limited technical data (including IP address) when they use the checkout page, as described in the Privacy Policy.</>,
      <><b>Explain how crypto payments differ.</b> Make clear that crypto payments are final and cannot be charged back through {N}; that the exact amount must be sent before the price lock expires; that network fees apply; and that amounts are locked at a market rate at the time of checkout.</>,
      <><b>Own your commerce.</b> You alone are responsible for your products and services, pricing, descriptions, taxes, delivery, customer support, returns and refunds, consumer-protection and e-commerce disclosures, and for resolving any dispute with a Customer. Any refund is made by you, from your own wallet, outside {N}.</>,
      <><b>Verify before you deliver.</b> Confirm each payment server-side via the {N} invoice status endpoint before delivering goods or services. Never rely on a redirect or URL parameter alone.</>,
      <><b>Do not misrepresent {N}.</b> Do not state or imply that {N} endorses, guarantees or is responsible for you, your products, or any refund.</>,
      <><b>Handle personal data lawfully.</b> You are responsible for the legal basis, notices and consents for any Customer personal data you collect or pass to us (for example in an order reference), and you must not send us more personal data than is needed.</>,
    ]} />
    <P>If a Merchant fails to meet this section, we may suspend or terminate their access under Section 10.</P>
  </> },
  { title: "6. Customers", body: <>
    <P>If you pay through a {N} checkout page you are paying the Merchant, not {N}. Check the amount, address and network before sending. You are responsible for your wallet, your keys and the transaction you send. Questions about goods, services, delivery, pricing and refunds must be raised with the Merchant. {N} cannot refund or reverse a payment.</P>
  </> },
  { title: "7. Fees", body: <>
    <P>We do not currently charge Merchants a fee for the Service (our fee is 0%). We may introduce or change fees in the future and will give notice before any fee applies to you. Blockchain network fees are charged by the network, not by us.</P>
  </> },
  { title: "8. Acceptable use", body: <>
    <P>You must not, and must not help anyone to:</P>
    <L items={[
      "use the Service for anything unlawful, including fraud, money laundering, terrorist financing, sanctions evasion, or the sale of illegal goods or services;",
      "sell goods or services that are prohibited by law or that we reasonably consider high risk, such as weapons, counterfeit goods, stolen data, non-consensual or illegal sexual content, or illegal gambling;",
      "interfere with, overload, probe, scrape or reverse-engineer the Service, bypass rate limits or security measures, or attempt to access data that is not yours;",
      "create invoices at a rate or volume that degrades the Service for others;",
      "impersonate another person or business, or use the Service to mislead Customers about who they are paying;",
      "introduce malware, or test the Service for vulnerabilities without our written permission.",
    ]} />
  </> },
  { title: "9. Compliance, taxes and records", body: <>
    <P>You are responsible for complying with all laws that apply to you and your business, including licensing, anti-money-laundering, consumer-protection, tax (including income, sales, VAT and reporting obligations on crypto receipts) and record-keeping requirements. We do not collect or remit taxes on your behalf. Blockchain transactions are public; you should keep your own records.</P>
    <P>We may cooperate with law enforcement and regulators, and may preserve or disclose information where we reasonably believe it is required by law or necessary to protect rights, safety or the Service.</P>
  </> },
  { title: "10. Suspension and termination", body: <>
    <P>You may stop using the Service and request account deletion at any time. We may suspend, restrict or terminate access, remove invoices, or disable API keys, with or without notice, if we reasonably believe you have breached these Terms or applicable law, if your use creates risk or harm for us, other users or the network, or if required by law. Termination does not affect funds already sent to your wallet, which remain yours, since we never hold them. Sections that by their nature should survive termination will survive.</P>
  </> },
  { title: "11. Intellectual property", body: <>
    <P>The Service, including its software, design, name, logo and content, belongs to {N} or its licensors. We grant you a limited, revocable, non-exclusive, non-transferable licence to use the Service in accordance with these Terms. You keep all rights in your own content, brand and data, and grant us the limited right to use your business name and the information you provide solely to operate the Service for you.</P>
  </> },
  { title: "12. Third-party services", body: <>
    <P>The Service relies on third parties, including hosting and database providers, blockchain nodes and RPC providers, and market-price providers. We are not responsible for their availability, accuracy or actions. Price data is indicative, may differ from the price on any exchange and may be unavailable or delayed.</P>
  </> },
  { title: "13. Beta service and availability", body: <>
    <P>The Service is provided as an early, evolving product. We may change, suspend or discontinue any part of it at any time. We aim for reliable operation but do not guarantee uninterrupted or error-free service. You should start with small amounts, keep your own records and not rely on the Service as your only source of truth.</P>
  </> },
  { title: "14. Disclaimers", body: <>
    <P>To the fullest extent permitted by law, the Service is provided "as is" and "as available", without warranties of any kind, whether express, implied or statutory, including warranties of merchantability, fitness for a particular purpose, accuracy, non-infringement and uninterrupted operation. We do not warrant that payments will be detected, that prices will be accurate, or that the Service will be free of errors, delays or security vulnerabilities. Cryptocurrency is volatile and carries risk, including total loss of value; you accept those risks.</P>
  </> },
  { title: "15. Limitation of liability", body: <>
    <P>To the fullest extent permitted by law, we will not be liable for any indirect, incidental, special, consequential, exemplary or punitive damages, or for any loss of profits, revenue, data, goodwill or crypto-asset value, arising out of or relating to the Service, even if advised of the possibility. We are not liable for losses caused by user error (such as wrong addresses, wrong networks or wrong amounts), exposed API keys, blockchain behaviour, third-party outages, or the acts of Merchants or Customers.</P>
    <P>Our total aggregate liability for all claims relating to the Service will not exceed the greater of (a) the fees you paid us in the 12 months before the claim (which may be zero) and (b) US$100. Nothing in these Terms excludes liability that cannot be excluded by law, including for fraud or for death or personal injury caused by negligence.</P>
  </> },
  { title: "16. Indemnity", body: <>
    <P>You will defend, indemnify and hold harmless {N}, its operator, and its contractors from any claims, losses, liabilities and expenses (including reasonable legal fees) arising from your use of the Service, your breach of these Terms or the law, your products, services or content, your dealings with Customers (including failure to make the disclosures in Section 5), or your infringement of any third party's rights.</P>
  </> },
  { title: "17. Privacy", body: <>
    <P>Our <a href="/privacy">Privacy Policy</a> explains what data we process, including IP addresses, and why. It forms part of these Terms.</P>
  </> },
  { title: "18. Changes to these Terms", body: <>
    <P>We may update these Terms from time to time. We will post the new version with a new "last updated" date and, for material changes, take reasonable steps to notify Merchants (for example in the dashboard or by email). Continuing to use the Service after changes take effect means you accept them.</P>
  </> },
  { title: "19. Governing law and disputes", body: <>
    <P>These Terms are governed by the laws of {LEGAL.governingLaw}, without regard to conflict-of-law rules. The courts located there have exclusive jurisdiction, except where mandatory consumer law gives you the right to bring a claim elsewhere. Before starting a formal claim, please contact us at {contactEmail} so we can try to resolve the issue informally.</P>
  </> },
  { title: "20. No affiliation; names and trademarks", body: <>
    <P>{N} is an independent service. We are not affiliated with, endorsed by, sponsored by or otherwise connected to any other company, product, service or project that uses the same or a similar name, including any business that trades as "Payfi", "PayFi", "Payfy" or something similar, and "PayFi" is also used generally as a term for blockchain-based payments. Any resemblance of names is coincidental. If you are looking for another company with a similar name, you have reached the wrong site.</P>
    <P>We are likewise not affiliated with, endorsed by or partnered with the Solana Foundation, Solana Labs, PayPal, Stripe, Google, Supabase, Lovable, Binance, or any wallet, exchange or other third party named or referred to on our site or in these documents. Third-party names and marks belong to their owners and are used only to describe compatibility or the services we rely on. In particular, the Solana name and logo are trademarks of their respective owners. We show the Solana logo only to identify the network on which Customers pay, in our checkout and point-of-sale screens, and doing so does not imply any affiliation, endorsement or sponsorship. We claim no rights in it.</P>
  </> },
  { title: "21. General", body: <>
    <P>These Terms and the Privacy Policy are the whole agreement between you and {N} about the Service. If a provision is found unenforceable, the rest remains in effect. Our failure to enforce a right is not a waiver. You may not assign these Terms without our consent; we may assign them in connection with a business transfer. We are not liable for failures caused by events beyond our reasonable control. Notices to us go to {contactEmail}.</P>
  </> },
];

export const PRIVACY: Section[] = [
  { title: "1. Overview", body: <>
    <P>This Privacy Policy explains what personal data {operator} ("{N}", "we", "us") processes when you visit our website, use the merchant dashboard, or pay through a {N} checkout page, and what choices you have. We designed {N} to collect as little as possible: Customers do not create accounts, and we never ask Customers for names, emails or payment cards.</P>
  </> },
  { title: "2. Our roles", body: <>
    <L items={[
      <>For <b>Merchant account data</b> and technical data about visitors to our own pages, we are the <b>controller</b>.</>,
      <>For <b>Customer checkout data</b> processed on a Merchant's behalf (invoice amounts, order references), the Merchant decides why the data is collected and we act as their <b>processor / service provider</b>, while remaining a controller for security, abuse prevention and legal compliance.</>,
    ]} />
  </> },
  { title: "3. Data we process", body: <>
    <P><b>Merchants</b></P>
    <L items={[
      "Account data: the email address you sign up with and your authentication/session data (handled by our authentication provider).",
      "Business data: business name, optional success URL, and your Solana receiving wallet address.",
      "API key: we store only a one-way hash, never the key itself.",
      "Invoice and activity data: invoice IDs, amounts and currency, your own order reference, status, timestamps, the locked SOL amount and address, and the on-chain transaction signature once paid.",
    ]} />
    <P><b>Customers</b></P>
    <L items={[
      "Checkout data: the invoice you are paying and the amount, address and status shown to you.",
      "Technical data (see Section 4), including your IP address.",
      "On-chain data: when you pay, your transaction (including your wallet address, amount and time) is recorded on the public Solana blockchain. That is public by nature, outside our control, and cannot be deleted or altered by us or anyone else.",
    ]} />
    <P>We do <b>not</b> collect Customers' names, email addresses, postal addresses, card or bank details, or wallet private keys or seed phrases, and we will never ask for them. If a Merchant puts personal data in an order reference, that is the Merchant's responsibility.</P>
  </> },
  { title: "4. IP addresses and technical data", body: <>
    <P>Whenever your device loads a {N} page or calls our servers, your IP address and basic request metadata (such as date and time, requested path, browser/user-agent, and response status) are necessarily received by our hosting and infrastructure providers and recorded in their standard server, gateway and function logs.</P>
    <P><b>How we use IP addresses and these logs:</b></P>
    <L items={[
      "to deliver the pages and APIs you request and to keep them working (the connection cannot be made without an IP address);",
      "to secure the Service: detecting and preventing abuse, fraud, scraping, brute-force and denial-of-service attempts, and enforcing rate limits;",
      "to debug errors and investigate incidents;",
      "to comply with legal obligations and respond to lawful requests, and to establish, exercise or defend legal claims.",
    ]} />
    <P><b>What we do not do:</b> we do not store IP addresses in our application database or attach them to invoices or merchant records; we do not use IP addresses for advertising or profiling; we do not sell them; and we do not currently use them to work out your location. If this changes, we will update this policy first.</P>
    <P>Log data is kept only for the period set by the infrastructure providers (typically days to a few weeks), or longer if needed to investigate abuse, an incident or a legal matter.</P>
  </> },
  { title: "5. Cookies and local storage", body: <>
    <P>We do not use advertising or analytics cookies. If you log in as a Merchant, your authentication provider stores a session token in your browser's local storage so that you stay signed in; it is strictly necessary and is removed when you log out or clear your browser data. Customers on the checkout page are not given tracking cookies.</P>
    <P>Our pages load fonts from Google Fonts, which means your browser contacts Google's servers and your IP address is shared with Google in the process.</P>
  </> },
  { title: "6. Why we process data (legal bases)", body: <>
    <L items={[
      "Performing a contract: providing the Service to Merchants and operating checkout for their Customers.",
      "Legitimate interests: security, fraud and abuse prevention, debugging, and improving reliability, balanced against your rights.",
      "Legal obligation: complying with law, sanctions and lawful requests.",
      "Consent: only where we ask for it, which you can withdraw at any time.",
    ]} />
  </> },
  { title: "7. Who we share data with", body: <>
    <P>We do not sell personal data. We share it only with:</P>
    <L items={[
      "infrastructure providers that host the Service and store its data (database, authentication, serverless functions and website hosting);",
      "blockchain and price infrastructure: to check payments we send the Merchant's public receiving address and transaction identifiers to Solana RPC providers, and we request market prices from a price data provider. These requests do not include Customer personal data;",
      "the relevant Merchant, who can see the invoices and payment status for their own account;",
      "professional advisers, authorities and courts where required by law or to protect rights and safety;",
      "a successor, in a merger, acquisition or sale of assets, subject to this policy.",
    ]} />
  </> },
  { title: "8. International transfers", body: <>
    <P>Our providers may process data in countries other than yours, including outside the UK, EEA or Switzerland. Where required, we rely on appropriate safeguards such as standard contractual clauses or an adequacy decision.</P>
  </> },
  { title: "9. Retention", body: <>
    <L items={[
      "Merchant account and invoice data is kept while the account is active and for a reasonable period afterwards for accounting, security and legal reasons, then deleted or anonymised.",
      "Technical logs are kept for the short period described in Section 4.",
      "Public blockchain data is permanent and outside our control.",
    ]} />
  </> },
  { title: "10. Security", body: <>
    <P>We use measures such as encrypted connections, hashed API keys, access controls and row-level security on our database. No system is perfectly secure, and we cannot guarantee absolute security. Keep your credentials and API key private.</P>
  </> },
  { title: "11. Your rights", body: <>
    <P>Depending on where you live (for example under the GDPR, UK GDPR or California law) you may have the right to access, correct, delete, restrict or object to our processing of your personal data, to data portability, to withdraw consent, and to complain to your data-protection authority. We do not make decisions about you based solely on automated processing that have legal or similarly significant effects.</P>
    <P>To exercise a right, contact us at {contactEmail}. We may need to verify your identity. If you are a Customer and your request concerns an order, the Merchant may be the right party to contact, and we will help where we can. Please note that we cannot alter or erase data on the public blockchain.</P>
  </> },
  { title: "12. Children", body: <>
    <P>The Service is not directed to anyone under 18, and we do not knowingly collect their personal data. If you believe a child has provided us data, contact us and we will delete it.</P>
  </> },
  { title: "13. Merchant responsibilities", body: <>
    <P>Merchants must inform their Customers that payments are processed through {N}, link to this Privacy Policy and our Terms of Service, and have a lawful basis for any personal data they collect or send to us, as set out in Section 5 of our <a href="/terms">Terms of Service</a>.</P>
  </> },
  { title: "14. Changes to this policy", body: <>
    <P>We may update this policy and will post the new version here with a new "last updated" date. For material changes we will take reasonable steps to notify Merchants.</P>
  </> },
  { title: "15. Contact", body: <>
    <P>Questions or requests about privacy: {contactEmail}.</P>
  </> },
];
