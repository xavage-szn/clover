import type { Contract } from "@/lib/types";

/** Everything a contract shows, in one shape that the preview page and the PDF both draw from. */
export type ContractModel = {
  ref: string;
  title: string;
  kindLabel: string;
  dateText: string;
  intro: string;
  partyA: { role: string; name: string; detail: string };
  partyB: { role: string; name: string; detail: string };
  terms: { label: string; value: string }[];
  clauses: { heading: string; text: string }[];
  signatories: { name: string; role: string }[];
};

const LAW =
  "This agreement is governed by the laws of the Federal Republic of Nigeria. Any dispute is first raised through the Clover disputes centre and, if unresolved, is referred to the courts of competent jurisdiction.";

const KIND_LABEL: Record<Contract["kind"], string> = {
  investment: "Investment contract",
  loan: "Loan contract",
  company: "Company registration contract",
  shares: "Share purchase contract",
};

function clausesFor(kind: Contract["kind"]): { heading: string; text: string }[] {
  switch (kind) {
    case "loan":
      return [
        { heading: "1. The loan", text: "The Lender advances the principal to the Borrower through Clover. The principal reaches the Borrower as spendable funds when the Borrower accepts the Lender's offer." },
        { heading: "2. Interest and repayment", text: "The Borrower repays the principal plus the agreed interest in one payment on or before the due date. Repayment may be made earlier from the loan dashboard. The Lender is paid to the repayment account named in this contract." },
        { heading: "3. Late payment", text: "A loan unpaid after its due date is marked overdue. The status is visible to the Lender and to Clover, and the Borrower stays liable for the full amount owed." },
        { heading: "4. Records", text: "Clover keeps a record of every payment under this contract. Either party may download a copy at any time." },
        { heading: "5. Governing law", text: LAW },
      ];
    case "company":
      return [
        { heading: "1. Registration", text: "Clover registers the Company under the ticker named in this contract. The ticker is unique to the Company and cannot be changed or reused by another business." },
        { heading: "2. Shares", text: "The Company issues the number of shares stated here at the stated opening price. The Founder holds all shares until some are sold through a share offering or the market." },
        { heading: "3. Going live", text: "When the Company goes live, a part of its shares opens for trading on Clover. The Founder may then list further shares for sale as opportunities." },
        { heading: "4. Shareholders", text: "The Company shares profit with shareholders as dividends, with longer-term holders earning more per share. The remaining profit is reinvested into the Company to grow the value of every share." },
        { heading: "5. Conduct", text: "The Company must give accurate information to investors. Clover may suspend trading in a Company that breaches this contract." },
        { heading: "6. Governing law", text: LAW },
      ];
    case "shares":
      return [
        { heading: "1. The purchase", text: "The Holder buys the shares named in this contract and becomes a shareholder of the Company from the moment the payment is completed." },
        { heading: "2. Shareholder rights", text: "The Holder earns dividends from the Company's profit, may sell the shares on the Clover trade page, and receives the benefit of any growth in the Company's value." },
        { heading: "3. Risk", text: "Share prices move with trading and with the Company's results. The value of shares can fall as well as rise, and Clover does not guarantee a profit." },
        { heading: "4. Records", text: "Clover records every purchase, sale and dividend. Either party may download a copy of this contract at any time." },
        { heading: "5. Governing law", text: LAW },
      ];
    default:
      return [
        { heading: "1. The investment", text: "The Investor puts the amount stated in this contract into the Business's opportunity through Clover. Clover holds the funds and releases them to the Business under the terms of the opportunity." },
        { heading: "2. Returns", text: "The Business pays the Investor the return described in the terms when the project matures, in line with the funding type of the opportunity." },
        { heading: "3. Use of funds", text: "The Business asks investors before using project funds. Investors vote on each request, and approved requests are paid out through Clover." },
        { heading: "4. Records", text: "Clover keeps a record of every payment under this contract. Either party may download a copy at any time." },
        { heading: "5. Governing law", text: LAW },
      ];
  }
}

export function buildContractModel(
  contract: Contract,
  names: { investor: string; counterparty: string | null }
): ContractModel {
  const kind = contract.kind;
  const date = new Date(contract.signed_at);
  const dateText = Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("en-NG", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

  const roles: Record<Contract["kind"], { a: string; b: string; bName: string }> = {
    investment: { a: "Investor", b: "Business", bName: contract.business_name },
    loan: { a: "Lender", b: "Borrower", bName: contract.business_name },
    shares: { a: "Holder", b: "Company", bName: contract.business_name },
    company: { a: "Company", b: "Platform", bName: "Clover" },
  };
  const role = roles[kind];

  const partyA =
    kind === "company"
      ? { role: role.a, name: contract.business_name, detail: `Represented by ${contract.representative_name}, Founder and CEO` }
      : { role: role.a, name: names.investor, detail: "Individual account holder on Clover" };
  const partyB =
    kind === "company"
      ? { role: role.b, name: "Clover", detail: "Marketplace and escrow operator" }
      : { role: role.b, name: role.bName, detail: `Represented by ${contract.representative_name}, Owner and CEO` };

  const signatories =
    kind === "company"
      ? [
          { name: contract.representative_name, role: `Founder and CEO, ${contract.business_name}` },
          { name: "Clover", role: "Authorised for the platform" },
        ]
      : [
          { name: names.investor, role: role.a },
          { name: contract.representative_name, role: `${role.b}: Owner and CEO, ${contract.business_name}` },
        ];

  return {
    ref: contract.ref,
    title: contract.title,
    kindLabel: KIND_LABEL[kind],
    dateText,
    intro:
      kind === "company"
        ? `This contract is made on ${dateText} between ${contract.business_name} and Clover.`
        : `This contract is made on ${dateText} between ${partyA.name} (the ${role.a}) and ${partyB.name} (the ${role.b}).`,
    partyA,
    partyB,
    terms: contract.terms,
    clauses: clausesFor(kind),
    signatories,
  };
}
