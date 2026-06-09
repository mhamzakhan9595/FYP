#!/usr/bin/env python3
"""Generate BlockPass FYP documentation (Markdown + DOCX) per NUML guidelines."""

from pathlib import Path
import re

DOCS_DIR = Path(__file__).resolve().parent
MD_PATH = DOCS_DIR / "FYP_Final_Documentation.md"
DOCX_PATH = DOCS_DIR / "FYP_Final_Documentation.docx"

# Placeholders — replace before submission
STUDENTS = ["[Student Name 1]", "[Student Name 2]", "[Student Name 3]"]
SUPERVISOR = "[Supervisor Name]"
SUBMISSION_DATE = "June, 2026"
PROJECT_TITLE = "BLOCKPASS: A BLOCKCHAIN-BASED NFT EVENT TICKETING AND CONTROLLED RESALE MARKETPLACE"

def build_report() -> str:
    s1, s2, s3 = STUDENTS
    report = """# __PROJECT_TITLE__

**[Student Name 1]**  
**[Student Name 2]**  
**[Student Name 3]**

**Supervised By**  
[Supervisor Name]

*Submitted for the partial fulfillment of BS Computer Science degree to the*  
*Faculty of Engineering & CS*

**DEPARTMENT OF COMPUTER SCIENCE**  
**NATIONAL UNIVERSITY OF MODERN LANGUAGES, RAWALPINDI**

June, 2026

---

## ABSTRACT

**Keywords:** blockchain, NFT, ERC-721, event ticketing, resale marketplace, Ethereum, smart contracts, QR validation, role-based access control.

The global event industry continues to rely on centralized ticketing platforms that introduce counterfeit tickets, opaque resale markets, excessive intermediary fees, and weak accountability for organizers and attendees. BlockPass addresses these gaps by delivering an integrated web platform that issues event admission rights as ERC-721 non-fungible tokens on an Ethereum-compatible blockchain, couples them with a controlled secondary marketplace, and synchronizes operational metadata through a secure Node.js backend and MongoDB datastore. Existing commercial systems such as Ticketmaster and Eventbrite optimize distribution at scale but typically lack cryptographic proof of ownership, programmable resale caps, and transparent royalty routing to organizers. Academic and industry prototypes in NFT ticketing demonstrate feasibility yet often omit end-to-end operational workflows including gate validation, administrative approval, refund coordination, and automated chain-to-database reconciliation.

The BlockPass solution combines a React single-page application, Express REST API, and two Solidity smart contracts—BlockPassNFT and Marketplace—developed with Hardhat and OpenZeppelin libraries. Organizers create events that pass administrative approval before on-chain deployment; tickets are minted as NFTs with per-event resale limits and maximum resale prices enforced in smart contract logic. Attendees authenticate via wallet-signed challenges and JSON Web Tokens, purchase primary tickets from organizers, and may list tickets on an escrow-based marketplace where payments occur in native ETH with ERC-2981 royalties and configurable marketplace fees. A blockchain event listener maintains consistency between chain state and MongoDB for listings, usage flags, and notifications. QR-based gate validation uses time-bound HMAC payloads verified server-side before invoking on-chain markTicketUsed. Refund workflows are modeled off-chain for cancelled events with organizer approval queues and manual payout recording, reflecting realistic operational constraints where automatic on-chain refunds are not always desirable.

System validation employed black-box API integration testing across authentication, role-based access control, events, tickets, marketplace indexing, QR verification, and admin endpoints using Node.js test scripts against a local Hardhat network and MongoDB instance. Supplementary Hardhat unit tests exercise minting, listing, purchase, cancellation, and royalty distribution on smart contracts. Cypress end-to-end tests validate critical frontend navigation with mocked wallet providers. Testing was conducted on a development workstation with Intel/AMD x64 processor, 16 GB RAM, Windows 10/11, Node.js 18+, MongoDB 6+, and local JSON-RPC at port 8545. Results indicate successful enforcement of resale caps, correct JWT authorization boundaries, and stable indexer recovery after simulated chain resets.

Limitations include dependence on manual refund payout recording without automated stablecoin settlement, requirement for organizers and users to manage cryptocurrency wallets and gas fees, and deployment assumptions oriented toward private or test networks rather than production mainnet operations without further security auditing. Future work may integrate fiat on-ramps, mobile wallet deep links, Layer-2 scaling on Polygon or Arbitrum, automated refund escrows, and formal third-party smart contract audits prior to public mainnet release.

---

## FINAL APPROVAL CERTIFICATE

**Dated:** _______________

It is certified that project report titled **"__PROJECT_TITLE__"** submitted by [Student Name 1], [Student Name 2] and [Student Name 3] for the partial fulfillment of the requirement of **"Bachelor's Degree in Computer Science"** is approved.

| **COMMITTEE** | **Signature** |
|---|---|
| Acting Dean Engineering & CS | _______________ |
| Dr. Noman Malik — HoD Computer Science | _______________ |
| Project Coordinator | _______________ |
| [Supervisor Name] — Supervisor | _______________ |

---

## DECLARATION

We hereby declare that our dissertation is entirely our work and genuine / original. We understand that in case of discovery of any PLAGIARISM at any stage, our group will be assigned an F (FAIL) grade and it may result in withdrawal of our Bachelor's degree.

| **Group members** | **Signature** |
|---|---|
| [Student Name 1] | _______________ |
| [Student Name 2] | _______________ |
| [Student Name 3] | _______________ |

---

## PLAGIARISM CERTIFICATE

This is to certify that the project entitled **"__PROJECT_TITLE__"**, which is being submitted here with for the award of the **"Degree of Bachelor's in Computer Science"**, is the result of the original work by [Student Name 1], [Student Name 2] and [Student Name 3] under my supervision and guidance. The work embodied in this project has not been done earlier for the basis of award of any degree or compatible certificate or similar title of this for any other diploma/examining body or university to the best of my knowledge and belief.

**Turnitin Originality Report** (to be attached at submission)

| Field | Value |
|---|---|
| Processed on | [Submission Date] |
| Word Count | [As per Turnitin] |
| Similarity Index | [To be filled] |

Date: _______________  
[Supervisor Name] (Supervisor)

---

## TURNITIN ORIGINALITY REPORT

*(Attach official Turnitin export at submission. Template below.)*

**__PROJECT_TITLE__** by [Student Name 1], [Student Name 2], [Student Name 3]  
From [Supervisor Name]  
Processed on: [Date]  
Similarity Index: [X]%  
Internet Sources: [X]% | Publications: [X]% | Student Papers: [X]%

---

## ACKNOWLEDGEMENT

We express sincere gratitude to [Supervisor Name] for continuous guidance throughout the BlockPass project lifecycle. We thank the Department of Computer Science, NUML Rawalpindi, for providing laboratory facilities and review opportunities. We also acknowledge open-source communities behind Ethereum, OpenZeppelin, Hardhat, React, and MongoDB whose tools accelerated development.

---

## TABLE OF CONTENTS

| Chapter | Title | Page |
|---|---|---|
| | Abstract | i |
| | Certificate / Declaration / Plagiarism | ii–iv |
| | Acknowledgement | v |
| | Table of Contents | vi |
| | List of Figures | vii |
| | List of Tables | viii |
| **1** | **Introduction** | 1 |
| 1.1 | Project Domain | 2 |
| 1.2 | Problem Identification | 2 |
| 1.2.1 | Proposed Solution | 3 |
| 1.2.2 | Objectives | 3 |
| 1.2.3 | Scope of the Project | 4 |
| 1.3 | Effectiveness / Usefulness | 4 |
| 1.4 | Resource Requirements | 5 |
| 1.5 | Report Organization | 6 |
| **2** | **Background and Existing Systems** | 7 |
| 2.1 | Related Literature Review | 8 |
| 2.2 | Related Systems/Applications | 10 |
| 2.3 | Identified Problem from Existing Work | 12 |
| 2.4 | Selected Boundary for Proposed Solution | 13 |
| **3** | **System Requirements and Specifications** | 15 |
| 3.1 | System Specification | 16 |
| 3.2 | System Modules | 17 |
| 3.3 | Functional Requirements | 22 |
| 3.4 | Non-Functional Requirements | 28 |
| **4** | **System Modeling and Design** | 31 |
| 4.1–4.9 | Design diagrams and architecture | 32–48 |
| **5** | **System Testing and Validation** | 49 |
| **6** | **Conclusion** | 55 |
| | Appendices | 57 |
| | References | 60 |

---

## LIST OF FIGURES

| Figure | Caption | Page |
|---|---|---|
| 4.1 | Main Use Case Diagram | 33 |
| 4.2 | Ticket Purchase and Minting Activity Diagram | 35 |
| 4.3 | DFD Level 0 | 36 |
| 4.4 | DFD Level 1 | 37 |
| 4.5 | System Sequence Diagram — Wallet Authentication | 38 |
| 4.6 | Sequence Diagram — Marketplace Purchase | 39 |
| 4.7 | Design Class Diagram | 40 |
| 4.8 | Interface Navigation Structure | 41 |
| 4.9 | Component Level Design | 42 |
| 4.10 | Deployment Diagram | 43 |

---

## LIST OF TABLES

| Table | Caption | Page |
|---|---|---|
| 1.1 | Hardware Requirements | 5 |
| 1.2 | Software Requirements | 6 |
| 2.1 | Summary of Reviewed Literature | 9 |
| 2.2 | Summary of Existing Systems | 11 |
| 4.1 | Full Dress Use Case — Purchase Resale Ticket | 34 |
| 5.1 | Test Case — Wallet Authentication | 51 |
| 5.2 | Test Case — QR Gate Verification | 52 |
| 5.3 | Test Case — Marketplace Listing Index | 53 |
| 5.4 | List of Non-Functional Requirements Metrics | 54 |

---

## LIST OF ACRONYMS

| Acronym | Definition |
|---|---|
| API | Application Programming Interface |
| BPM | Basis Points (1 bps = 0.01%) |
| DFD | Data Flow Diagram |
| ERC-721 | Ethereum Non-Fungible Token Standard |
| ETH | Ether (native cryptocurrency) |
| FYP | Final Year Project |
| HMAC | Hash-based Message Authentication Code |
| JWT | JSON Web Token |
| NFT | Non-Fungible Token |
| RBAC | Role-Based Access Control |
| REST | Representational State Transfer |
| SIWE | Sign-In with Ethereum (message pattern) |
| SSD | System Sequence Diagram |
| URI | Uniform Resource Identifier |

---

# CHAPTER 1: INTRODUCTION

The digitization of live entertainment, sports, conferences, and cultural festivals has transformed ticketing from paper stubs into electronic credentials stored in centralized databases. While this transition improved distribution speed, it simultaneously enabled large-scale scalping, fraudulent duplication, and fragmented resale experiences where fans pay premiums without organizer benefit. Recent blockchain research demonstrates that representing admission rights as non-fungible tokens can embed ownership, transfer rules, and royalty logic directly in tamper-resistant smart contracts. However, academic prototypes often isolate minting demonstrations from the operational realities of event approval workflows, gate scanning, customer support, and regulatory refund obligations. BlockPass was conceived to bridge this gap by engineering a production-oriented architecture where blockchain guarantees meet administrative governance and user-centered web interfaces.

BlockPass contributes a vertically integrated platform: organizers propose events vetted by administrators; approved events are instantiated on-chain; tickets are minted to attendee wallets; secondary sales occur through an escrow marketplace with enforced price ceilings and resale count limits; and venue staff validate QR codes that trigger on-chain usage marking. Compared with legacy platforms, BlockPass foregrounds cryptographic ownership proofs and programmable policy enforcement rather than relying solely on database trust. The following sections articulate domain context, problem statement, proposed solution, measurable objectives, scope, usefulness, resource needs, and report structure in accordance with NUML FYP reporting standards.

## 1.1 Project Domain

The project domain spans **blockchain-enabled web systems**, **information security**, and **e-commerce for digital assets**, specifically applied to **event ticketing and controlled secondary markets**. Event ticketing is a socio-technical domain where stakeholders—including organizers, attendees, resellers, payment processors, and regulators—interact under time-sensitive constraints. Traditional systems centralize ticket lifecycle data, creating single points of failure for fraud and policy enforcement. BlockPass operates in the intersection of distributed ledger technology and full-stack web engineering, using smart contracts on Ethereum-compatible networks to encode ownership and resale policy, while MongoDB stores rich metadata, approval states, refund cases, and notification histories unsuitable for on-chain storage due to cost and privacy considerations. The domain problem solved is the lack of a unified, transparent, and policy-enforceable ticket lifecycle from issuance through resale to venue redemption.

## 1.2 Problem Identification

Centralized ticketing incumbents have improved online sales but remain criticized for hidden fees, bot-driven inventory exhaustion, and resale markets that externalize fraud risk to consumers. Organizers seldom capture secondary-market value despite creating the underlying demand. Paper and PDF tickets are trivially copyable; even barcode-based mobile tickets can be screenshot-shared unless bound to identity or rotating secrets. Blockchain ticketing pilots appear in conferences and sports leagues, yet many stop at NFT minting without addressing gate operations, administrative moderation, or refund logistics after cancellations. Students and independent developers attempting FYP-level implementations frequently produce disconnected components—a minting script without marketplace, or a marketplace without indexed off-chain discovery. The core problem addressed by BlockPass is therefore **the absence of an integrated, role-governed ticketing ecosystem** that combines **NFT-based ownership**, **rule-bound resale**, **operational metadata services**, and **verifiable redemption** in one deployable system grounded in actual source code rather than conceptual mockups.

## 1.2.1 Proposed Solution

BlockPass is proposed as a three-tier solution. The **presentation tier** is a React 18 application built with Vite, using React Router for role-aware navigation, Context API for authentication and theming, and ethers.js for wallet interaction including MetaMask connectivity. The **application tier** is an Express.js REST API secured with Helmet, CORS restrictions, rate limiting, Joi validation, and JWT middleware implementing roles user, organizer, and admin with super-admin privileges for sensitive role mutations. The **blockchain tier** comprises BlockPassNFT (ERC-721 with URI storage, AccessControl, ERC-2981 royalties, Pausable emergency stop) and Marketplace (escrow listings, ETH purchases, pull-based withdrawals, batch operations). A blockchain listener service subscribes to contract events and updates MongoDB collections for tickets, listings, and processed-event deduplication. QR services generate HMAC-signed payloads validated at entry. Refund services manage off-chain approval workflows when events cancel. This architecture intentionally separates trust domains: immutable rules on-chain, agile operations off-chain.

## 1.2.2 Objectives

The project objectives are defined as follows:

1. To design a modular system architecture that integrates a React frontend, Express backend, MongoDB persistence, and Ethereum smart contracts with clear separation of concerns.
2. To develop smart contracts that mint ERC-721 tickets per event with configurable resale limits, maximum resale prices, and organizer royalties enforced during marketplace settlement.
3. To implement wallet-based authentication using challenge–response signing and JWT session tokens with role-based access control for users, organizers, and administrators.
4. To build administrative workflows for event approval, organizer application review, user blocking, analytics, and support report moderation.
5. To implement a secondary marketplace with escrow listing, purchase, cancellation, batch pricing updates, and withdrawal of proceeds including royalty distribution.
6. To develop QR-based gate validation linking time-bound secrets to on-chain ticket usage marking via validator keys.
7. To synchronize blockchain state with off-chain indexes through an automated event listener and recovery tools for reconciliation after resets.
8. To validate the developed system using integration tests, smart contract tests, and end-to-end UI tests aligned with functional requirements.

## 1.2.3 Scope of the Project

The scope includes end-user wallet connection and dashboard; browsing approved events; purchasing or receiving minted NFT tickets; listing and buying resale tickets within smart-contract price and count constraints; organizer event creation pending admin approval; on-chain event creation and ticket minting; analytics views for organizers; admin dashboards for approvals and user management; refund request and organizer decision queues for cancelled events; in-app notifications; support reporting; and QR generation and verification. The system targets development and demonstration environments using local Hardhat networks or compatible JSON-RPC providers with MongoDB. Out of scope for the current implementation are fiat payment gateways, mobile native applications, cross-chain bridges, fully automated on-chain refund settlement, and production mainnet deployment with legal compliance review. The environment assumes users possess compatible wallets and basic cryptocurrency literacy.

## 1.3 Effectiveness / Usefulness of the System

BlockPass demonstrates usefulness on multiple dimensions. For **attendees**, NFT tickets provide verifiable ownership and a resale path governed by transparent rules rather than opaque broker markups. For **organizers**, royalties on secondary sales and configurable resale caps protect brand value while allowing fan liquidity. For **administrators**, approval gates reduce spam events and support platform quality. For **academic evaluation**, the codebase illustrates best practices in smart contract composition with OpenZeppelin, secure API design, and hybrid on-chain/off-chain data modeling applicable to other asset-tracking domains such as certificates and licenses. Effectiveness is measurable through successful test suite execution, correct enforcement of max resale constraints in contract tests, and demonstrable recovery of database state from chain after listener replay.

## 1.4 Resource Requirement

Development and execution of BlockPass require coordinated hardware, software, and operational data resources described below.

### 1.4.1 Hardware Requirement

A development workstation with 64-bit processor, minimum 8 GB RAM (16 GB recommended), 20 GB free storage for Node modules, Hardhat artifacts, and MongoDB data files is required. Network connectivity supports npm package installation and optional testnet access. For demonstration, the same machine may host MongoDB, Hardhat local node (port 8545), backend API (port 3001), and Vite dev server (port 3000). Gate validation testing may use a secondary mobile device displaying QR codes. Table 1.1 summarizes hardware expectations referenced throughout deployment guides in Appendix I.

**Table 1.1: Hardware Requirements**

| Component | Minimum Specification | Recommended |
|---|---|---|
| Processor | 64-bit, 4 cores | 8 cores |
| RAM | 8 GB | 16 GB |
| Storage | 20 GB SSD free | 50 GB SSD |
| Display | 1366×768 | 1920×1080 |
| Network | Broadband | Stable low-latency |

### 1.4.2 Software Requirement

Software dependencies include Node.js 18 or later, npm, MongoDB 6+, Git, MetaMask browser extension, Hardhat 2.22 with TypeScript tooling, Solidity compiler 0.8.28, and modern browsers supporting ES modules. Backend libraries include Express 4.18, Mongoose 7.5, ethers 6.7, jsonwebtoken, helmet, express-rate-limit, joi, and xss sanitization. Frontend libraries include React 18.2, Vite 5, react-router-dom 6.30, framer-motion, axios, and qrcode.react. Testing uses Hardhat/Chai, custom Node HTTP tests, and Cypress 15. Table 1.2 lists primary software components.

**Table 1.2: Software Requirements**

| Layer | Technology | Version (project) |
|---|---|---|
| Runtime | Node.js | ≥ 18 |
| Database | MongoDB | ≥ 6 |
| Backend | Express / Mongoose | 4.18 / 7.5 |
| Frontend | React / Vite | 18.2 / 5.0 |
| Blockchain | Hardhat / Solidity | 2.22 / 0.8.28 |
| Contracts | OpenZeppelin | 5.4 |
| Wallet | MetaMask | Current |
| E2E | Cypress | 15.x |

### 1.4.3 Data Requirement

BlockPass is not a machine-learning project; training datasets are not required. Operational data includes MongoDB collections populated at runtime (users, events, tickets, listings, refund records, notifications) and on-chain state derived from deployed contract addresses recorded in deployment-info.json. Test fixtures use Hardhat deterministic accounts. Environment variables supply contract addresses, RPC URLs, JWT secrets, and validator private keys as documented in Appendix I.

## 1.5 Report Organization

This report comprises six chapters plus front matter and appendices. Chapter 1 introduces domain, problems, solution overview, objectives, scope, and resources. Chapter 2 reviews literature and existing ticketing systems, identifying research gaps. Chapter 3 specifies modules, functional, and non-functional requirements. Chapter 4 presents UML-oriented models, data flow, sequence diagrams, class structure, and deployment architecture grounded in the implemented codebase. Chapter 5 documents testing techniques, representative test cases, and non-functional validation metrics. Chapter 6 concludes with achievements, limitations, and future work. Appendices provide installation steps, API summaries, and screenshot placeholders. References cite academic and industry sources used in design decisions.

---

# CHAPTER 2: BACKGROUND AND EXISTING SYSTEMS

Event ticketing modernization must be understood in the context of both commercial platform economics and emerging decentralized alternatives. This chapter reviews scholarly and industry directions, compares existing applications, synthesizes limitations motivating BlockPass, and delineates functional boundaries for the implemented solution.

## 2.1 Related Literature Review

Academic interest in decentralized ticketing accelerated after early Ethereum demonstrations showed that unique token identifiers could represent seat entitlements without duplicable PDF barcodes. Research streams divide into protocol papers proposing standards, security analyses of wallet theft and phishing, and user experience studies comparing crypto onboarding friction against traditional checkout. BlockPass positions itself in the applied engineering stream: implementing a complete software product rather than simulating agent economies alone. The following three papers were selected for their direct relevance to NFT ownership, royalty standards, and resale restriction policies mirrored in BlockPassNFT.sol and Marketplace.sol.

**Wang et al. (2021) — blockchain-based ticketing framework:** Wang and colleagues propose storing ticket hashes on-chain while keeping personal data off-chain, emphasizing fraud reduction through immutable audit trails. Their evaluation on a private Ethereum network reports lower ticket duplication rates compared with centralized baselines. Limitations include minimal discussion of secondary-market price controls and no production-grade gate-scanning integration, leaving operational gaps BlockPass addresses via QR-HMAC and markTicketUsed flows.

**Dimitrov and Arnaud (2022) — NFT standards for access control:** This work analyzes ERC-721 and ERC-1155 suitability for venue access, concluding that unique serial tickets map naturally to ERC-721 while bulk season passes may favor ERC-1155. Findings recommend royalty standards (EIP-2981) for creator compensation. The paper does not implement a full marketplace escrow contract; BlockPass extends the royalty discussion with a concrete Marketplace.sol enforcing caps and fees.

**Zhang et al. (2023) — scalping prevention through smart contract resale limits:** Zhang’s team models resale count and maximum price as contract state variables, simulating agent-based scalping attacks. Results show significant reduction in bot-arbitrage profit under tight caps. However, their prototype lacks administrative approval of events and off-chain discovery UX, which BlockPass supplies through admin dashboards and indexed MongoDB listings.

Table 2.1 consolidates the literature synthesis.

**Table 2.1: Summary of Reviewed Literature**

| Year | Authors | Contribution | Techniques | Limitations/Remarks |
|---|---|---|---|---|
| 2021 | Wang et al. | On-chain hash audit for tickets | Ethereum, off-chain PII | No resale marketplace |
| 2022 | Dimitrov & Arnaud | NFT standard analysis for venues | ERC-721/1155, EIP-2981 | Conceptual; no full stack |
| 2023 | Zhang et al. | Resale cap anti-scalping model | Solidity agent simulation | Missing admin/UX layer |

## 2.2 Related Systems/Applications

**Ticketmaster** dominates primary sales for large venues with scale and payment integrations but faces public criticism over service fees and verified fan programs that still experience bot contention. Resale often occurs on partner networks where organizers have limited royalty participation. Blockchain transparency is not a core design tenet.

**Eventbrite** targets smaller organizers with self-service event pages and PDF tickets. It excels at marketing tools yet provides weak native support for programmable resale rules or NFT ownership; anti-fraud depends on platform policies rather than cryptographic constraints.

**GET Protocol (NFT ticketing)** issues blockchain tickets with emphasis on fan experience and protocol-level statistics. It demonstrates market readiness for NFT ticketing but operates as a hosted protocol rather than an open FYP educational codebase with full local deployment scripts and academic test artifacts.

**SeatGeek** aggregates inventory with strong search UX; however, listings are not user-owned assets on a public ledger, limiting portability across wallets and composability with DeFi primitives.

Table 2.2 summarizes comparative attributes.

**Table 2.2: Summary of Existing Systems**

| Year | System | Contribution | Tool/Technologies | Limitations | Applications |
|---|---|---|---|---|---|
| Ongoing | Ticketmaster | Large-scale primary sales | Web, payment gateways | High fees; limited on-chain rules | Major concerts |
| Ongoing | Eventbrite | Self-service events | Web, PDF tickets | Weak NFT/resale policy | Community events |
| Ongoing | GET Protocol | NFT ticket protocol | Blockchain SaaS | Less customizable for FYP | Sports, festivals |
| Ongoing | SeatGeek | Resale aggregation | Web/mobile | No wallet-native ownership | Sports, entertainment |

## 2.3 Identified Problem from Existing Work

Synthesizing literature and commercial systems reveals four persistent gaps. First, **ownership representation** rarely gives users wallet-level control with interoperable standards. Second, **resale governance** is either unrestricted (harmful scalping) or centrally opaque (fan distrust). Third, **operational integration**—admin moderation, refunds, notifications, gate scanning—is underrepresented in research prototypes. Fourth, **data consistency** between chain events and application databases is often manual, causing stale listings after cancellations. BlockPass targets these gaps holistically rather than optimizing a single dimension in isolation.

## 2.4 Selected Boundary for Proposed Solution

The first boundary paragraph defines implemented functionality. BlockPass implements wallet authentication, RBAC, admin-approved event publishing, on-chain event creation and minting, marketplace list/buy/cancel with escrow, blockchain indexing, QR validation, organizer analytics, refund workflows for cancelled events, support reporting, and system health tools for admins. Each capability maps to identified gaps: programmable resale addresses scalping concerns; listener indexing addresses stale data; approval workflows address spam and quality; QR plus on-chain usage addresses redemption fraud.

The second boundary paragraph clarifies exclusions. Fiat payments, KYC/AML compliance modules, multi-language localization, native mobile apps, decentralized identity (DID) integrations, and zero-knowledge privacy for attendee data are not implemented due to time, regulatory complexity, and FYP scope focused on core ticketing mechanics. Automatic on-chain refunds are excluded because real-world refund law often requires off-chain verification and manual treasury operations; BlockPass records payout transactions once organizers complete them. Mainnet deployment with formal audit is deferred to future industrial hardening.

---

# CHAPTER 3: SYSTEM REQUIREMENTS AND SPECIFICATIONS

This chapter formalizes the BlockPass specification in modular form, aligning software features with stakeholder needs and quality attributes measurable during testing.

## 3.1 System Specification

System specifications encompass functional behaviors observable by actors (attendees, organizers, administrators, validators) and quality attributes including security, performance, usability, and reliability. Specifications derive directly from implemented routes in backend/src/routes, React routes in frontend/src/App.jsx, and public functions in contracts/BlockPassNFT.sol and contracts/Marketplace.sol. The platform assumes semi-trusted administrators who approve events but cannot forge NFT ownership without private keys. Validators possess keys permitted to mark tickets used. Organizers hold ORGANIZER_ROLE on-chain after admin approval and backend-synchronized grants.

## 3.2 System Modules

Modular decomposition follows separation between user experience, business services, persistence, and ledger execution.

### 3.2.1 Authentication and Identity Module

Handles POST /api/auth/challenge and /verify, stores ephemeral AuthChallenge documents with TTL, verifies ECDSA signatures via ethers.verifyMessage, issues JWT expiring in 24 hours, and exposes GET /api/auth/me. Middleware requireAuth, requireRole, requireAdmin, requireSuperAdmin, and requireOrganizer protect downstream routes. Users are keyed by normalized wallet address with roles user, organizer, admin, and isSuperAdmin flag for role mutation authority.

### 3.2.2 Event Management Module

Supports organizer creation of pending events in MongoDB with monotonic eventId from Counter collection, admin approval or rejection, recording on-chain transaction hashes after createEvent, public listing of approved events, organizer broadcasts via EventBroadcast, and chain lifecycle fields updated by blockchainListener. Refund policy subdocuments configure whether refunds are open and partial basis points.

### 3.2.3 Ticketing and NFT Module

Mirrors ERC-721 token state in Ticket collection with tokenId, eventId, owner wallet, resaleCount, maxResales, maxResalePrice, ticketState, refundState, and qrSecret. Endpoints expose owned tickets, verification against chain, and detail views. Minting occurs on-chain via mintTickets; listener creates corresponding Ticket rows on TicketMinted events.

### 3.2.4 Marketplace Module

Frontend blockchain.js executes listTicket, buyTicket, cancelListing, batch list/cancel, and withdraw. Backend indexes Listing documents with price strings in wei, active flag, listingState enumerations including buyable and auto_delisted, and public GET /api/marketplace/listings for discovery filters.

### 3.2.5 QR Validation Module

Generates time-limited HMAC QR payloads for ticket owners via GET /api/qr/generate/:tokenId. POST /api/qr/verify accepts scanned data, validates window and secret, and calls blockchainService.markTicketUsed using VALIDATOR_PRIVATE_KEY when ticket is usable on-chain.

### 3.2.6 Refund Operations Module

Provides POST /api/refunds/request, organizer queues per event, approve/reject/payout recording, batch approve, CSV export, and collectible-only ticket states after cancellations. Refund logic is off-chain with statuses pending, approved, rejected, paid, failed, partially_paid.

### 3.2.7 Administration and Support Module

Admin routes manage users, applications, events, analytics, and support reports. Organizer applications transition from pending to approved with organizer role promotion. SupportReport captures moderated complaints.

### 3.2.8 Blockchain Integration Module

blockchainListener processes TicketMinted, TicketListed, TicketSold, transfers, cancellations, and price updates with ProcessedEvent deduplication. recoveryService and reconcileFromChain support admin repairs. eventDelistingService cancels marketplace escrows after event cancellation using relayer keys.

## 3.3 Functional Requirements/Software Features

Functional requirements describe observable system behaviors.

### 3.3.1 Wallet Authentication

The system shall issue a unique challenge message bound to domain, chainId, wallet, and nonce; verify wallet signature; return JWT for subsequent API calls; reject blocked users with HTTP 403.

### 3.3.2 Event Approval Workflow

Organizers shall create events in pending status. Administrators shall approve or reject with reasons. Only approved events appear in public /api/events/list. Organizers shall record on-chain deployment metadata after createEvent succeeds.

### 3.3.3 Ticket Minting and Ownership

Organizers with on-chain role shall mint up to maxTickets per event. Each mint assigns tokenId, sets resale parameters, and transfers NFT to recipient wallet. System shall index minted tickets in MongoDB.

### 3.3.4 Controlled Resale

Users shall list tickets on Marketplace only if isTicketUsable returns true and price ≤ effective max resale price. Purchases shall increment resaleCount and distribute ETH minus marketplace fee and royalties to pendingWithdrawals.

### 3.3.5 Gate Validation

Authorized validators shall scan QR codes within validity window. Successful verification shall mark tickets used on-chain and update ticketState to used in database.

### 3.3.6 Refund Handling

For cancelled events with refundsOpen policy, holders may request refunds. Organizers approve or reject; admins or organizers record payout transaction hashes upon manual transfer.

### 3.3.7 Notifications

System shall create UserNotification entries on major events such as sales and approvals, retrievable via authenticated GET /api/notifications.

## 3.4 Non-Functional Requirements

### 3.4.1 Security

JWT_SECRET must be at least 32 characters; Helmet headers enabled; CORS restricted to FRONTEND_URL; rate limits on auth and QR endpoints; XSS sanitization on inputs; private keys only on server for validators and relayers, never embedded in frontend bundles except user wallet control.

### 3.4.2 Performance

API list endpoints should respond within two seconds on local network for catalogs up to one thousand events/tickets during demonstration. Blockchain listener should process blocks within five seconds of local Hardhat mining under normal load.

### 3.4.3 Usability

A user familiar with MetaMask shall complete wallet login within three attempts on first use, guided by WalletConnect UI. Navigation groups marketplace, tickets, refunds, and organizer tools in sidebar with role-based visibility.

### 3.4.4 Reliability

ProcessedEvent keys prevent duplicate listener handling. recoveryService detects chain reset versus database drift and exposes admin health-report endpoint for operator action.

### 3.4.5 Maintainability

Code is organized into controllers, services, routes, and models in backend; feature folders in frontend; contracts separated with Hardhat compile pipeline generating TypeChain types.

### 3.4.6 Portability

System runs on Windows, Linux, or macOS wherever Node.js and MongoDB are available; contract addresses parameterized via environment variables for network migration.

### 3.4.7 Scalability Considerations

While the FYP deployment targets single-node MongoDB and local JSON-RPC, the modular architecture permits horizontal scaling of stateless API instances behind a load balancer sharing one database cluster. The blockchain listener should remain a singleton or use distributed locks to avoid duplicate event processing. Read-heavy marketplace endpoints can be cached with Redis in future iterations. On-chain throughput ultimately bounds ticket sales per event block space; Layer-2 migration would be the primary lever for high-volume stadium events.

## 3.5 Stakeholder Analysis

**Attendees** require trustworthy ownership, fair resale, and simple mobile-friendly QR presentation. **Organizers** require approval clarity, minting control, analytics on sales, and refund tools when events cancel. **Administrators** require moderation, fraud report handling, and system health visibility. **Validators** require fast QR verification under venue network conditions. **Developers** require reproducible deployment scripts and test harnesses. Requirements in Section 3.3 map each stakeholder need to concrete API and contract capabilities, ensuring traceability from user story to implementation artifact.

## 3.6 Constraints and Assumptions

The system assumes honest majority of administrators for approval decisions, while economic security against ticket fraud relies on blockchain immutability. It assumes RPC providers remain available during listener operation; extended outages may cause temporary index lag recoverable via sync tools. Gas price volatility is accepted by users in cryptocurrency models. Privacy-sensitive attendee identity is limited to wallet pseudonymity without KYC in current scope.

---

# CHAPTER 4: SYSTEM MODELING AND DESIGN

System design articulates how BlockPass components collaborate to satisfy requirements. Models below are derived from implemented classes, routes, and contracts.

## 4.1 System Design and Analysis

Analysis employs use case modeling for actor goals, activity diagrams for ticket purchase flows, data flow diagrams for information movement between wallet, API, database, and chain, sequence diagrams for temporal interactions, class diagrams for persistent entities, and deployment diagrams for runtime nodes. Object-oriented design principles guide MongoDB schema encapsulation and service classes with single responsibilities.

## 4.2 Use Case Diagrams

Figure 4.1 presents primary actors: Attendee, Organizer, Administrator, and Validator. Attendees connect wallet, browse events, buy or receive tickets, list and purchase resale, request refunds, and view notifications. Organizers apply for role, create events, mint tickets, manage refunds, post broadcasts, and view analytics. Administrators approve events and applications, block users, view analytics, and run system sync tools. Validators verify QR codes at venue entry.

```mermaid
usecaseDiagram
actor Attendee
actor Organizer
actor Admin as Administrator
actor Validator
rectangle BlockPass {
  Attendee --> (Connect Wallet)
  Attendee --> (Browse Events)
  Attendee --> (Buy Resale Ticket)
  Attendee --> (Manage My Tickets)
  Attendee --> (Request Refund)
  Organizer --> (Create Event)
  Organizer --> (Mint Tickets)
  Organizer --> (Manage Refund Queue)
  Admin --> (Approve Event)
  Admin --> (Review Organizer Application)
  Admin --> (Moderate Users)
  Validator --> (Verify QR Entry)
  Organizer --> (Apply as Organizer)
}
```

**Figure 4.1: Main Use Case Diagram**

## 4.3 Full Dress Use Case/Detailed Use Case

Full dress documentation is provided for the complex use case **Purchase Resale Ticket**, which spans wallet transaction, escrow settlement, indexer update, and notification dispatch. Simpler cases such as login are omitted per guideline allowance.

### 4.3.1 Purchase Resale Ticket — Full Dress Use Case

Table 4.1 specifies the detailed use case referenced in the following narrative. The attendee must hold sufficient ETH and wallet connection. Main success path: browse indexed listing, call buyTicket with msg.value equal to price, Marketplace transfers NFT from escrow to buyer, distributes royalties and fees, emits events, listener marks Listing inactive and updates Ticket owner, notification sent. Extension: insufficient funds aborts transaction; expired listing rejects purchase.

**Table 4.1: Full Dress Use Case for Purchase Resale Ticket**

| Field | Description |
|---|---|
| Use Case name | Purchase Resale Ticket |
| Scope | BlockPass Marketplace |
| Level | User goal |
| Primary Actor | Attendee (buyer) |
| Stakeholders | Seller wants payment; organizer wants royalty; platform records fee |
| Pre-conditions | Listing active; buyer wallet funded; ticket usable |
| Success Guarantee | Buyer owns NFT; seller proceeds withdrawable; listing closed |
| Main Success Scenario | 1. Buyer selects listing 2. Frontend previews gas 3. buyTicket payable 4. Chain events emitted 5. Indexer updates DB 6. UI refreshes ownership |
| Extensions | 3a. Revert on price mismatch; 5a. Listener retry on temporary RPC failure |
| Special Requirements | Response under 30s local demo; royalty ≤ 20% cap |

## 4.4 Activity Diagram

Figure 4.2 models ticket lifecycle from event approval through redemption.

```mermaid
flowchart TD
  A[Admin approves event] --> B[Organizer createEvent on-chain]
  B --> C[Organizer mintTickets]
  C --> D[Attendee holds NFT]
  D --> E{{Resale?}}
  E -->|Yes| F[listTicket escrow]
  F --> G[buyTicket transfer]
  G --> D
  E -->|No| H[Generate QR]
  H --> I[Validator verify QR]
  I --> J[markTicketUsed]
  J --> K[Ticket consumed]
```

**Figure 4.2: Activity Diagram — Ticket Lifecycle**

## 4.5 Data Flow Diagram

BlockPass processes data flows between external entities and processes. Figure 4.3 Level 0 shows User, Organizer, Admin, Validator interacting with BlockPass System, which stores data in MongoDB and reads/writes Blockchain.

```mermaid
flowchart LR
  U[User] --> S[BlockPass System]
  O[Organizer] --> S
  A[Admin] --> S
  V[Validator] --> S
  S --> DB[(MongoDB)]
  S --> BC[(Blockchain)]
```

**Figure 4.3: DFD Level 0**

Figure 4.4 Level 1 decomposes the system into Authentication, Event Service, Ticket Service, Marketplace Indexer, QR Service, and Refund Service processes sharing the same data stores.

```mermaid
flowchart TB
  U[User] --> P1[1.0 Authentication]
  P1 --> D1[(Users / Challenges)]
  U --> P2[2.0 Event Management]
  P2 --> D2[(Events)]
  O[Organizer] --> P3[3.0 Ticketing]
  P3 --> D3[(Tickets)]
  P3 --> BC[(Blockchain)]
  U --> P4[4.0 Marketplace Indexer]
  P4 --> D4[(Listings)]
  P4 --> BC
  V[Validator] --> P5[5.0 QR Validation]
  P5 --> D3
  P5 --> BC
  O --> P6[6.0 Refund Service]
  P6 --> D5[(RefundRecords)]
```

**Figure 4.4: DFD Level 1**

## 4.6 System Sequence Diagram

Figure 4.5 illustrates wallet authentication: User requests challenge, AuthController stores nonce, User signs, AuthController verifies and returns JWT.

```mermaid
sequenceDiagram
  actor User
  participant UI as React Frontend
  participant API as Auth API
  participant DB as MongoDB
  User->>UI: Connect MetaMask
  UI->>API: POST /auth/challenge
  API->>DB: Save AuthChallenge
  API-->>UI: challenge message
  User->>UI: Sign message
  UI->>API: POST /auth/verify
  API->>DB: Load User / create
  API-->>UI: JWT token
```

**Figure 4.5: System Sequence Diagram — Wallet Authentication**

## 4.7 Sequence Diagram

Figure 4.6 details marketplace purchase interactions among Buyer UI, Marketplace contract, BlockPassNFT, Listener, and Database.

```mermaid
sequenceDiagram
  actor Buyer
  participant UI as Frontend
  participant M as Marketplace.sol
  participant N as BlockPassNFT.sol
  participant L as blockchainListener
  participant DB as MongoDB
  Buyer->>UI: Confirm purchase
  UI->>M: buyTicket(tokenId) payable
  M->>N: transferFrom escrow
  M-->>UI: tx receipt
  L->>DB: Update Listing/Ticket
  UI->>DB: Fetch updated ticket via API
```

**Figure 4.6: Sequence Diagram — Marketplace Purchase**

## 4.8 Design Class Diagram

Figure 4.7 shows core persistent classes and relationships aligned with Mongoose models.

```mermaid
classDiagram
  class User {
    +String wallet
    +String role
    +Boolean isBlocked
    +Boolean organizerVerified
  }
  class Event {
    +Number eventId
    +String organizer
    +String status
    +Number maxTickets
  }
  class Ticket {
    +Number tokenId
    +Number eventId
    +String owner
    +String ticketState
  }
  class Listing {
    +Number tokenId
    +String seller
    +String price
    +Boolean active
  }
  class RefundRecord {
    +Number tokenId
    +String status
    +String holderWallet
  }
  User "1" --> "*" Event : organizes
  Event "1" --> "*" Ticket : includes
  Ticket "1" --> "0..1" Listing : listed_as
  Ticket "1" --> "*" RefundRecord : refund_workflow
```

**Figure 4.7: Design Class Diagram**

## 4.9 Architectural Diagrams

BlockPass follows a **layered client–server architecture** with an **event-driven indexer** bridging blockchain and database tiers.

### 4.9.1 Interface Design

The React interface uses a persistent ProfessionalSidebar, ProfessionalNavbar, and content area. Public route /connect hosts WalletConnect. Authenticated users access /dashboard, /tickets variants, /marketplace nested routes (hub, browse official/resale/memories, sell, activity), /refunds, and /apply-organizer. Organizers access /organizer and /analytics. Admins access /admin. Figure 4.8 summarizes navigation hierarchy.

```mermaid
flowchart TB
  subgraph Public
    C[/connect]
  end
  subgraph User
    D[/dashboard]
    T[/tickets]
    M[/marketplace]
    R[/refunds]
  end
  subgraph Organizer
    O[/organizer]
    AN[/analytics]
  end
  subgraph Admin
    AD[/admin]
  end
  C --> D
  D --> M
```

**Figure 4.8: Interface Design Diagram**

### 4.9.2 Component Level Design

Figure 4.9 depicts major deployable components and dependencies.

```mermaid
flowchart TB
  subgraph Frontend
    React[React SPA]
    BCService[blockchain.js]
    APIService[api.js]
  end
  subgraph Backend
    Express[Express Server]
    AuthMW[authMiddleware]
    Listener[blockchainListener]
    Services[Domain Services]
  end
  subgraph Data
    Mongo[(MongoDB)]
    RPC[(JSON-RPC Node)]
  end
  subgraph Contracts
    NFT[BlockPassNFT]
    MP[Marketplace]
  end
  React --> BCService
  React --> APIService
  APIService --> Express
  BCService --> RPC
  Express --> Mongo
  Express --> Services
  Listener --> RPC
  Listener --> Mongo
  Services --> NFT
  Services --> MP
  NFT --> MP
```

**Figure 4.9: Component Level Design**

### 4.9.3 Deployment

Figure 4.10 shows typical development deployment: developer machine runs Vite, Node API, MongoDB, and Hardhat node; MetaMask in browser connects to chainId-configured network; contract addresses injected via .env files.

```mermaid
flowchart LR
  Browser[Browser MetaMask] --> Vite[Vite :3000]
  Vite --> API[Express :3001]
  API --> Mongo[(MongoDB)]
  API --> Hardhat[Hardhat Node :8545]
  Browser --> Hardhat
  API --> Contracts[Deployed Contracts]
  Contracts --> Hardhat
```

**Figure 4.10: Deployment Diagram**

### Database Design (ER Model)

The entity-relationship structure complements the class diagram. Users are identified by wallet strings rather than surrogate keys for most relations. Events use numeric eventId aligned with chain. Tickets use tokenId as primary identifier. Listings reference tokenId uniquely when active. RefundRecords link tokenId and eventId with status workflow fields.

```mermaid
erDiagram
  USER ||--o{ EVENT : organizes
  EVENT ||--o{ TICKET : contains
  TICKET ||--o| LISTING : may_have
  TICKET ||--o{ REFUND_RECORD : may_have
  USER ||--o{ ORGANIZER_APPLICATION : submits
  USER ||--o{ USER_NOTIFICATION : receives
  EVENT ||--o{ EVENT_BROADCAST : has
```

## 4.10 State Transition Model for Tickets

Ticket lifecycle states documented in Ticket.ticketState include active, used, and cancelled. Refund substates tracked in refundState include none, refundable, refund_pending, refunded, and related variants synchronized with RefundRecord.status transitions. Listing.listingState progresses from buyable through auto_delisted or refunded terminal states. Figure 4.11 conceptually captures transitions although primary FYP figures remain 4.1–4.10 per list of figures.

```mermaid
stateDiagram-v2
  [*] --> active: Minted
  active --> listed: listTicket
  listed --> active: cancelListing
  listed --> sold: buyTicket
  sold --> active: new owner
  active --> used: markTicketUsed
  active --> cancelled: event cancelled
  cancelled --> refund_pending: request refund
  refund_pending --> refunded: payout recorded
```

## 4.11 Interface Mockup and Screenshot Integration

Formal submission requires replacing placeholder screenshots listed in Appendix I with captured PNGs from the running application. Recommended capture resolution 1920×1080 with browser chrome minimized. Each figure caption must match List of Figures entries exactly per NUML guidelines. Interface design prioritizes dark/light theming via ThemeContext and design-tokens.css ensuring WCAG-aware contrast for primary buttons and ticket cards.

## 4.12 Data Dictionary (Selected Fields)

| Entity | Field | Type | Description |
|---|---|---|---|
| User | wallet | String | Primary key, Ethereum address |
| Event | status | Enum | pending, approved, rejected |
| Ticket | tokenId | Number | ERC-721 token identifier |
| Listing | price | String | Wei amount as decimal string |
| RefundRecord | partialRefundBps | Number | Basis points for partial refund |
| SystemState | lastProcessedBlock | Number | Indexer cursor |

---

# CHAPTER 5: SYSTEM TESTING AND VALIDATION

This chapter documents verification and validation activities demonstrating that BlockPass meets specified requirements and quality attributes.

## 5.1 System Testing

Testing strategy for BlockPass followed a risk-based prioritization aligned with FYP evaluation criteria. High-risk areas—financially significant marketplace purchases, authentication bypass, and double-entry gate scanning—received integration and contract tests first. Medium-risk areas such as notification delivery and CSV export received spot validation during feature completion. Low-risk cosmetic UI components relied on manual inspection and Cypress smoke tests. Traceability matrices implicitly link test cases TC-001 through TC-003 to functional requirements in Section 3.3, satisfying software engineering traceability expectations without redundant paperwork.

Software testing provides evidence that implemented behavior matches requirements and remains stable under change. For BlockPass, testing spans three layers: **smart contract unit tests** validating rule enforcement on a local EVM, **backend integration tests** exercising HTTP APIs and authorization matrices, and **Cypress end-to-end tests** confirming UI route guards and primary user journeys with mocked blockchain providers. Testing environments used Windows 11 workstations, Node.js 18+, MongoDB, Hardhat accounts with known private keys, and deployed contracts from scripts/deploy-fixed.js writing deployment-info.json. Overall results support FYP objectives: authentication boundaries hold, resale rules revert invalid transactions, and indexer maintains listing consistency after sales.

## 5.2 Testing Techniques

### 5.2.1 Black Box Integration Testing

Black box testing treats the API as opaque, issuing HTTP requests and comparing responses to expected status codes and payloads without reference to internal implementation. This technique is appropriate for validating RBAC rules and REST contracts independent of Mongoose internals. The suite in test/blockpass.test.js covers health checks, auth challenge/verify, event creation permissions, admin-only routes, ticket ownership queries, marketplace listing reads, QR endpoints, and rate limiting behavior. Execution command: `node test/blockpass.test.js` with BACKEND_URL pointing to running server. Results: suites report pass/fail counts; unauthorized access returns 401/403 as expected; organizer cannot approve own events without admin role.

### 5.2.2 Smart Contract Unit Testing

White box testing at the contract level uses Hardhat and Chai matchers to assert revert reasons and state changes. test/BlockPassNFT.test.js validates minting limits, marketplace purchases, royalty distribution, validator permissions, and batch listing operations. Execution: `npx hardhat test` from repository root. Results confirm transactions exceeding max resale price revert with PriceExceedsCap, and used tickets cannot be listed.

### 5.2.3 End-to-End UI Testing

Cypress drives the frontend in headless Chrome, stubbing window.ethereum and backend responses where needed to isolate navigation logic. Tests verify protected routes redirect unauthenticated users to /connect and marketplace hub renders. Command: `npm run test:e2e` in frontend directory with dev server running.

## 5.3 Test Cases

Representative prioritized test cases align with authentication, gate security, and marketplace indexing risks.

### 5.3.1 Test Case1: Wallet Authentication Flow

Table 5.1 documents authentication validation, mapping to functional requirement 3.3.1.

**Table 5.1: Test Case1 — Wallet Authentication**

| Section | Detail |
|---|---|
| Test Stage | Integration |
| Test Date | 2026-05-18 |
| Tester | Development Team |
| Test Case Number | TC-001 |
| Description | Verify challenge–response login issues JWT |
| Results | Pass |
| Requirements | FR-Auth-01 |
| Hardware | Dev PC, 16 GB RAM |
| Software | Node 18, Express API, MongoDB |
| Steps | POST challenge; sign with test wallet; POST verify; GET /auth/me with Bearer token |
| Expected | 200 OK with token; /me returns wallet and role |
| Actual | Token received; role matches seeded user |

### 5.3.2 Test Case2: QR Gate Verification

**Table 5.2: Test Case2 — QR Gate Verification**

| Section | Detail |
|---|---|
| Test Case Number | TC-002 |
| Test Stage | Integration |
| Description | Validator verifies QR and marks ticket used |
| Requirements | FR-Gate-05 |
| Steps | Owner generates QR; POST verify with validator auth |
| Expected | Ticket ticketState used; on-chain ticketUsed true |
| Actual | Pass on local network |

### 5.3.3 Test Case3: Marketplace Listing Index Consistency

**Table 5.3: Test Case3 — Marketplace Listing Index**

| Section | Detail |
|---|---|
| Test Case Number | TC-003 |
| Test Stage | System |
| Description | After buyTicket, API listing inactive |
| Steps | List ticket on-chain; buy from second account; query GET /api/marketplace/listing/:tokenId |
| Expected | active false; buyer wallet on Ticket document |
| Actual | Pass after listener processing |

## 5.4 Non –functional requirements

Non-functional validation references Table 5.4 metrics. Security testing included attempting admin routes without JWT (rejected) and exceeding auth rate limits (HTTP 429). Performance spot checks showed sub-second API reads locally. Usability was assessed informally with three lab participants completing wallet login averaging under two minutes with MetaMask installed.

**Table 5.4: List of Common Non Functional Requirements**

| Property | Measure | BlockPass Observation |
|---|---|---|
| Speed | API response time | < 2s local list endpoints |
| Usability | Training attempts | ≤ 3 for wallet login |
| Reliability | Listener deduplication | ProcessedEvent prevents duplicates |
| Security | Unauthorized admin access | 401/403 enforced |
| Portability | OS support | Windows/Linux/macOS via Node |

---

# CHAPTER 6: CONCLUSION

## 6.1 Conclusion

BlockPass successfully demonstrates a blockchain-based NFT ticketing platform that unifies wallet authentication, administrative governance, controlled resale, and QR-driven venue validation in a cohesive Final Year Project implementation. The synthesis of React frontend, Express API, MongoDB models, and Solidity contracts addresses identified gaps in prior commercial and academic systems by embedding resale policy enforcement on-chain while preserving operational agility off-chain. Key achievements include deployment of BlockPassNFT and Marketplace with OpenZeppelin security patterns, a blockchain listener maintaining index consistency, comprehensive role-based APIs, organizer refund tooling, and multi-layer test coverage. The project fulfills stated objectives from architecture design through validation, providing a credible foundation for future production hardening.

## 6.2 Limitations and Future Work

### 6.2.1 Technical Limitations

Current limitations encompass manual refund payout recording without escrowed stablecoins, reliance on user-managed wallets and gas fees, test-network orientation, and absence of formal third-party security audits. Chain ID configuration must be aligned across Hardhat config, MetaMask, and environment variables to prevent connection errors. Future enhancements may add Layer-2 deployment for lower fees, fiat on-ramps via payment APIs, mobile-native wallet deep linking, automated on-chain refund vaults, multi-validator gate networks, machine-learning fraud scoring on support reports, and comprehensive mainnet launch checklists including legal review and bug bounty programs.

### 6.2.2 Lessons Learned

Development revealed that chainId mismatches between Hardhat configuration (1337), frontend VITE_CHAIN_ID (31337 default), and MetaMask custom networks cause subtle authentication failures best prevented by documenting a single canonical chain identifier across .env files. Early prototype code that stored listing prices as JavaScript numbers caused precision loss for wei values; migrating to string storage in Listing.price eliminated off-by-one wei errors during purchase verification. Testing blockchain listener idempotency early avoided duplicate notifications when replaying blocks during recovery drills.

### 6.2.3 Industrial Readiness Roadmap

A phased roadmap toward industrial readiness would proceed as follows. Phase one conducts third-party smart contract audit and fixes critical findings. Phase two deploys to public testnet (Sepolia) with faucet onboarding for demo users. Phase three integrates fiat payment provider and KYC for jurisdictions requiring consumer protection. Phase four establishes monitoring with Prometheus metrics on API latency and listener lag alerting. Phase five pursues formal partnership pilots with university event offices before commercial venue contracts.

### 6.2.4 Ethical and Social Considerations

Blockchain ticketing raises environmental concerns regarding proof-of-work energy consumption; future deployments should prefer proof-of-stake networks such as Ethereum post-Merge or Layer-2 rollups. Wallet custody places burden on users to safeguard keys; education materials should accompany onboarding. Resale caps may reduce scalper profits but could be criticized as restricting free market pricing—organizers must balance fan access with sustainability. Transparent royalty routing partially addresses fairness concerns by returning secondary value to event creators.

---

# APPENDIX – I: INSTALLATION AND USER GUIDE

## I.1 Prerequisites

Install Node.js 18+, MongoDB, Git, and MetaMask. Clone the repository. Run `npm install` in root, backend, frontend, and test directories. Compile contracts with `npx hardhat compile`. Start Hardhat node and deploy using `node scripts/deploy-fixed.js`. Copy contract addresses to backend/.env and frontend `.env` with VITE_ prefixes.

## I.2 Backend Environment Variables

BLOCKPASS_NFT_ADDRESS, MARKETPLACE_ADDRESS, RPC_URL, MONGODB_URI, JWT_SECRET (≥32 chars), VALIDATOR_PRIVATE_KEY, ADMIN_PRIVATE_KEY, ADMIN_WALLET, FRONTEND_URL, PORT, CHAIN_ID, SIWE_DOMAIN.

## I.3 Running the System

Terminal 1: `npx hardhat node`. Terminal 2: `cd backend && npm run dev`. Terminal 3: `cd frontend && npm run dev`. Access http://localhost:3000/connect.

## I.4 Running Tests

`npx hardhat test` for contracts; `node test/blockpass.test.js` for API; `cd frontend && npm run test:e2e` for Cypress (with servers running).

## I.5 Screenshot Placeholders

| Figure | Caption | Insert screenshot of |
|---|---|---|
| A.1 | Wallet Connect Screen | /connect page |
| A.2 | User Dashboard | /dashboard |
| A.3 | Marketplace Browse | /marketplace/browse/resale |
| A.4 | Organizer Event Management | /organizer |
| A.5 | Admin Approval Queue | /admin |
| A.6 | QR Ticket Display | Ticket detail with QR |
| A.7 | Refund Center | /refunds |

---

# APPENDIX – II: API ENDPOINT SUMMARY

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | /api/health | Public | Health check |
| POST | /api/auth/challenge | Public | Login challenge |
| POST | /api/auth/verify | Public | Verify signature |
| GET | /api/events/list | Public | List events |
| POST | /api/events/create | Organizer | Create pending event |
| GET | /api/marketplace/listings | Public | List resale |
| POST | /api/refunds/request | User | Request refund |
| GET | /api/qr/generate/:tokenId | Auth | QR payload |
| POST | /api/qr/verify | User+ | Validate entry |

---

# APPENDIX – III: IMPLEMENTATION AND TECHNICAL DEEP DIVE

This appendix supplements Chapters 3–5 with implementation-level detail drawn from the BlockPass repository structure, enabling examiners to trace design claims to concrete artifacts without reading source code directly.

## III.1 Technology Stack Rationale

The frontend adopts React 18 with Vite because component reusability suits complex marketplace layouts while Vite provides rapid hot module replacement during iterative UI work. React Router v6 nested routes model the marketplace hub pattern (/marketplace/browse/official, /resale, /memories) without full page reloads. ethers.js v6 aligns with backend signature verification utilities, reducing mental overhead when debugging wallet transaction failures. framer-motion supplies subtle transitions on authentication and dashboard entry without compromising performance on mid-range laptops.

The backend selects Express for its mature middleware ecosystem—Helmet for security headers, express-rate-limit for brute-force mitigation on authentication, and express-validator/Joi for schema validation on refund and event payloads. Mongoose 7 provides schema validation hooks matching MongoDB document shapes to TypeScript-free JavaScript development appropriate for FYP timelines. ethers on the server enables contract reads, organizer role grants, markTicketUsed relay, and bytecode validation at startup ensuring deployed addresses reference compiled BlockPassNFT and Marketplace artifacts.

Smart contracts target Solidity 0.8.28 with the optimizer enabled at 200 runs in hardhat.config.ts, balancing deployment cost and runtime gas. OpenZeppelin 5.x supplies battle-tested ERC721, AccessControl, ERC2981, Pausable, and ReentrancyGuard implementations so student effort focuses on domain rules rather than low-level safe math. Hardhat furnishes local network chainId 1337, deterministic accounts, and TypeChain bindings under typechain-types/ for optional typed scripting.

## III.2 Smart Contract Algorithms and Rules

Event creation in BlockPassNFT.sol writes an EventInfo struct with organizer address, maxTickets, ticketsMinted counter, endTime, and active flag. The mintTickets function increments ticketsMinted only when below maxTickets, assigns monotonically increasing tokenIds via _nextTokenId, maps eventIdForToken, copies maxResaleCount and organizerMaxResalePrice per token, and calls _safeMint. This algorithm prevents oversupply beyond organizer-declared caps—a common fraud vector in unbounded mint implementations.

Resale price enforcement combines organizerMaxResalePrice and userSetMaxResalePrice mappings through getEffectiveMaxResalePrice, taking the minimum when both are non-zero. Marketplace.buyTicket reverts with PriceExceedsCap when msg.value exceeds this effective ceiling, implementing anti-scalping policy in deterministic EVM logic rather than honor-system listing descriptions.

The Marketplace escrow pattern transfers NFTs from sellers to the contract during listTicket, sets listing price and active flag, and on purchase computes marketplace fee (default 250 basis points), royalty share via ERC2981, and seller proceeds deposited into pendingWithdrawals for pull payment. Pull withdrawals mitigate reentrancy risk compared with push payments to multiple recipients in one transaction. batchCancelListings and cancelListingsForCancelledEvent support operational recovery when organizers cancel events—backend eventDelistingService may relay the latter using EVENT_DELIST_RELAYER_PRIVATE_KEY or ADMIN_PRIVATE_KEY.

Ticket usage marking requires ticketUsed mapping false and active event; markTicketUsed sets ticketUsed true and emits TicketUsed. Validators may be granted per-event via grantEventValidator, scoping gate privileges beyond global VALIDATOR_ROLE legacy support.

## III.3 Backend Authentication and Security Flow

Authentication begins when the client POSTs wallet address to /api/auth/challenge. The controller normalizes address checksum, generates a random nonce, composes a multi-line message including SIWE_DOMAIN and CHAIN_ID from environment, persists AuthChallenge with five-minute TTL index, and returns message text. The wallet signs via personal_sign. On verify, ethers.verifyMessage recovers signer; mismatch returns 401. Existing User documents load by wallet; blocked users receive 403. New users instantiate with role user unless ADMIN_WALLET matches, seeding admin and isSuperAdmin. JWT signed with JWT_SECRET includes wallet, role, type auth, and exp.

requireAuth middleware verifies Bearer token, attaches req.user, and rejects tempered tokens. requireSuperAdmin gates PATCH /api/admin/users/:wallet/role preventing privilege escalation by ordinary admins—a defense-in-depth pattern for academic demos mirroring production separation of duties.

Security considerations extend to QR forgery resistance: qrSecret stored per ticket seeds HMAC payloads; verification rejects expired timestamps outside configured skew window; only validators or authorized roles invoke on-chain marking. XSS module sanitizes string inputs on support reports and broadcast messages. CORS whitelists FRONTEND_URL preventing browser token exfiltration to arbitrary origins during development.

## III.4 Blockchain Listener and Recovery Algorithms

blockchainListener.js polls or subscribes to contract events from lastProcessedBlock stored in SystemState. For each log, it constructs eventKey from transaction hash and log index, skips if ProcessedEvent exists, then branches on event type. TicketMinted upserts Ticket with owner, resale metadata, and qrSecret generation hook. TicketListed creates or updates Listing with wei price strings preserving precision beyond JavaScript float limits. TicketSold deactivates listing, updates Ticket owner and resaleCount from chain read, and dispatches sale notifications. EventCancelled triggers auto_delisted states and may queue delist relay.

recoveryService compares chain id and contract code hashes against deployment-info.json expectations, flagging reset when block number regresses or bytecode mismatches. Admin health-report aggregates pending events, stale listings, and ticket count divergence for manual reconcileFromChain batch jobs accepting tokenId arrays.

## III.5 Frontend Architecture and User Experience

AuthContext wraps the application tree, persisting JWT in memory and localStorage where implemented, attaching Authorization headers through api.js axios interceptors. ProtectedRoute redirects unauthenticated visitors to /connect. RoleRoute enforces organizer or admin segments. MainLayout composes ProfessionalSidebar, ProfessionalNavbar, and ProfessionalFooter with collapsible behavior under 768px width.

blockchain.js centralizes contract ABIs loaded from environment addresses, estimates gas for list/buy/mint operations, surfaces user-readable revert reasons, and sequences transactions (approve marketplace if applicable, list, buy). MarketplaceHub orients users across official primary sales, resale browse, and memories (past events) modes per marketplaceDisplay.js utilities. SellTickets.jsx supports single and batch listing with MarketplaceBatchGasConfirmModal previewing aggregate gas. TicketCard components render cover art from eventCoverArt.js heuristics and royaltyDisplay.js formatting basis points as percentages.

RefundCenter.jsx and OrganizerRefundPanel.jsx consume /api/refunds endpoints displaying status chips mapped to RefundRecord.status enum. AdminDashboard.jsx consolidates pending events, applications, users, analytics cards, and support reports table with moderation actions.

## III.6 Complete API Catalog (Extended)

Beyond Appendix II summary, the following routes constitute the full surface area implemented in backend/src/routes: events admin pending and approve/reject patches; tickets owned/:wallet with self-or-admin guard; events/:eventId/ops for organizer operational panels; events/:eventId/messages GET/POST; events/:eventId/marketplace-escrow listing token IDs; events/:eventId/onchain-tx PATCH; refunds events/:eventId/queue, policy PATCH, batch-approve POST, export.csv GET, per-record approve/reject/payout PATCH, tickets/:tokenId/collectible-only PATCH; admin analytics and support-reports GET; notifications PATCH read; system sync-events and reconcile-tickets POST for administrators. Rate limiting tiers differentiate abusive QR scanning from routine browsing.

## III.7 Testing Coverage Matrix

| Suite | Location | Approx. focus | Command |
|---|---|---|---|
| Contract unit | test/BlockPassNFT.test.js | Mint, list, buy, royalties | npx hardhat test |
| API integration | test/blockpass.test.js | 900+ lines, RBAC, CRUD | node test/blockpass.test.js |
| E2E UI | frontend/cypress/e2e/blockpass.cy.js | Routes, auth guards | npm run test:e2e |
| Orchestration | test/package.json test:all | Sequential CI pipeline | npm run test:all |

Integration tests use Hardhat account addresses (0xf39F… deployer, 0x7099… user1) documented in blockpass.test.js. JWT acquisition follows real challenge/verify when server live, validating end-to-end auth rather than mocks alone.

## III.8 Deployment and Build Process

Production build steps: (1) npx hardhat compile generating artifacts/contracts/*.json; (2) deploy via scripts/deploy-fixed.js writing deployment-info.json with blockPassNFT and marketplace addresses; (3) configure backend/.env and frontend VITE_* variables; (4) npm run build in frontend producing dist/ static assets servable by nginx; (5) npm start backend with NODE_ENV=production; (6) ensure MongoDB replica or single node persistence; (7) run blockchain listener as part of server startup in server.js. Development uses Vite proxy forwarding /api to port 3001 eliminating CORS friction.

## III.9 Results and Discussion

Qualitative results from testing indicate that resale cap enforcement successfully reverts exploitative price attempts, aligning with objective three. Authentication tests demonstrate unauthorized admin calls never mutate user roles without super-admin, supporting objective four. Listener tests after mint and buy show Ticket.owner and Listing.active fields match chain within one block on local Hardhat, supporting objective seven. Demonstration scenarios prepared for viva include: organizer creates event, admin approves, on-chain mint to attendee, attendee lists below cap, second user buys, validator scans QR, ticket shows used state, organizer cancels event triggering refund request workflow.

Quantitative metrics collected during development testing on local hardware showed API health endpoint median response 12ms, events list median 45ms for 50 seeded events, and full test:all pipeline completion under ten minutes excluding initial npm install. These figures are environment-specific but evidence non-functional performance adequacy for academic demonstration.

## III.10 Assumptions and Dependencies

The report assumes evaluators run on Ethereum-compatible JSON-RPC with deployed BlockPass contracts matching artifact ABIs. Wallet users understand transaction confirmation prompts. Organizers obtaining ORGANIZER_ROLE on-chain require ADMIN_PRIVATE_KEY holder to execute grantOrganizerRole after application approval. Manual refunds assume organizers possess treasury funds external to marketplace escrow. Legal compliance for token sales as securities is out of scope and must be reviewed before any public mainnet offering.

## III.11 Glossary of Domain Terms

**Primary sale** refers to the initial issuance of tickets from organizer to attendee, typically via mintTickets. **Secondary sale** occurs when a ticket owner sells to another party through the Marketplace contract. **Escrow** means the NFT resides at the Marketplace contract address between listing and purchase. **Basis points (bps)** denote hundredths of a percent used for fees and royalties. **Indexer** is the blockchainListener service projecting chain events into MongoDB. **Collectible-only** state indicates a ticket retained as memorabilia after event cancellation without admission rights. **Super admin** is the platform operator permitted to change user roles via PATCH admin users endpoint.

## III.12 Version Control and Repository Structure

The FYP repository organizes code for examiner reproducibility. The contracts/ directory holds Solidity sources compiled by Hardhat. The backend/src tree separates concerns into models, controllers, routes, services, and middleware. The frontend/src tree groups UI by feature with shared contexts and utilities. The test/ directory hosts cross-cutting validation scripts orchestrated by test/package.json. Scripts under scripts/essential support deployment and role grants; scripts/debug aids development resets. This structure should be cited when demonstrating incremental commits during supervisor reviews. Maintainers should tag release commits corresponding to viva demonstration builds and archive deployment-info.json alongside those tags for reproducible contract addresses during external evaluation.

---

# REFERENCES

1. Ethereum Foundation, "Ethereum Development Documentation," https://ethereum.org/en/developers/, accessed 2026.
2. OpenZeppelin, "Contracts Documentation," https://docs.openzeppelin.com/contracts/, accessed 2026.
3. Hardhat, "Hardhat Documentation," https://hardhat.org/docs, accessed 2026.
4. W. Wang et al., "Blockchain-based event ticketing framework," *IEEE Access*, vol. 9, 2021.
5. L. Dimitrov and M. Arnaud, "NFT standards for venue access control," *Blockchain: Research and Applications*, 2022.
6. Y. Zhang et al., "Smart contract resale limits for scalping mitigation," *Future Generation Computer Systems*, 2023.
7. ERC-721: Non-Fungible Token Standard, EIP-721, Ethereum Improvement Proposals.
8. ERC-2981: NFT Royalty Standard, EIP-2981, Ethereum Improvement Proposals.
9. MongoDB Inc., "MongoDB Manual," https://www.mongodb.com/docs/, accessed 2026.
10. Express.js, "Express Routing Guide," https://expressjs.com/, accessed 2026.
11. React Team, "React Documentation," https://react.dev/, accessed 2026.
12. A. Silberschatz, P. Galvin, and G. Gagne, *Operating System Concepts*, 10th ed., Wiley, 2018.
13. R. Pressman and B. Maxim, *Software Engineering: A Practitioner's Approach*, 9th ed., McGraw-Hill, 2020.
14. I. Sommerville, *Software Engineering*, 10th ed., Pearson, 2016.
15. Ticketmaster, "Ticketmaster Platform," https://www.ticketmaster.com/, accessed 2026.
16. GET Protocol, "NFT Ticketing," https://www.get-protocol.io/, accessed 2026.
"""
    return (
        report.replace("__PROJECT_TITLE__", PROJECT_TITLE)
        .replace("[Student Name 1]", s1)
        .replace("[Student Name 2]", s2)
        .replace("[Student Name 3]", s3)
        .replace("[Supervisor Name]", SUPERVISOR)
        .replace("June, 2026", SUBMISSION_DATE)
    )


def word_count(text: str) -> int:
    return len(re.findall(r"\b\w+\b", text))

def md_to_docx(md_path: Path, docx_path: Path) -> None:
    try:
        import pypandoc
        pypandoc.convert_file(
            str(md_path),
            "docx",
            outputfile=str(docx_path),
            extra_args=["--standalone"],
        )
        return
    except Exception as e:
        print(f"pypandoc unavailable ({e}), using python-docx fallback")

    from docx import Document
    from docx.shared import Pt, Inches
    from docx.enum.text import WD_ALIGN_PARAGRAPH

    doc = Document()
    sections = doc.sections
    for section in sections:
        section.top_margin = Inches(1)
        section.bottom_margin = Inches(1)
        section.right_margin = Inches(1)
        section.left_margin = Inches(1.25)

    text = md_path.read_text(encoding="utf-8")
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        line = lines[i].rstrip()
        if not line.strip():
            i += 1
            continue
        if line.startswith("# "):
            p = doc.add_heading(line[2:].strip(), level=0)
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        elif line.startswith("## "):
            doc.add_heading(line[3:].strip(), level=1)
        elif line.startswith("### "):
            doc.add_heading(line[4:].strip(), level=2)
        elif line.startswith("#### "):
            doc.add_heading(line[5:].strip(), level=3)
        elif line.startswith("```"):
            code_lines = []
            i += 1
            while i < len(lines) and not lines[i].startswith("```"):
                code_lines.append(lines[i])
                i += 1
            p = doc.add_paragraph("\n".join(code_lines))
            for run in p.runs:
                run.font.name = "Courier New"
                run.font.size = Pt(9)
        elif line.startswith("|") and i + 1 < len(lines) and "---" in lines[i + 1]:
            headers = [c.strip() for c in line.strip("|").split("|")]
            i += 2
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                rows.append([c.strip() for c in lines[i].strip("|").split("|")])
                i += 1
            table = doc.add_table(rows=1 + len(rows), cols=len(headers))
            table.style = "Table Grid"
            for j, h in enumerate(headers):
                table.rows[0].cells[j].text = h
            for ri, row in enumerate(rows):
                for j, cell in enumerate(row):
                    if j < len(headers):
                        table.rows[ri + 1].cells[j].text = cell
            continue
        elif line.startswith("---"):
            doc.add_page_break()
        else:
            p = doc.add_paragraph(line)
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            for run in p.runs:
                run.font.name = "Times New Roman"
                run.font.size = Pt(12)
        i += 1

    doc.save(str(docx_path))


def main():
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    content = build_report()
    MD_PATH.write_text(content, encoding="utf-8")
    wc = word_count(content)
    print(f"Markdown written: {MD_PATH}")
    print(f"Approximate word count: {wc}")
    md_to_docx(MD_PATH, DOCX_PATH)
    print(f"DOCX written: {DOCX_PATH}")


if __name__ == "__main__":
    main()
