    const { expect } = require("chai");
    const { ethers } = require("hardhat");

    describe("BlockPassNFT + Marketplace - COMPLETE PRODUCTION TEST SUITE", function() {
        let nft, marketplace;
        let owner, organizer, user, validator, attacker, admin;

        beforeEach(async function() {
            [owner, organizer, user, validator, attacker, admin] = await ethers.getSigners();
            
            const NFT = await ethers.getContractFactory("BlockPassNFT");
            nft = await NFT.deploy("ipfs://test/");
            await nft.waitForDeployment();
            
            const Marketplace = await ethers.getContractFactory("Marketplace");
            marketplace = await Marketplace.deploy(await nft.getAddress());
            await marketplace.waitForDeployment();
            
            await nft.setMarketplaceAddress(await marketplace.getAddress());
            await nft.grantOrganizerRole(organizer.address);
            await nft.grantOrganizerRole(owner.address);
        });

        // ==================== EXISTING TESTS (KEEP ALL) ====================
        // ... (keep all your existing 13 tests - they're excellent)

        // ==================== NEW TESTS FOR MISSING FUNCTIONS ====================

        describe("adminTransfer() - Admin Moving Tickets", function() {
            beforeEach(async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                await nft.connect(organizer).mintTickets(1, user.address, 1, 0, 0);
            });

            it("adminTransfer moves ticket without consuming resale slot", async function() {
                const tokenId = 0;
                const beforeResaleCount = await nft.getResaleCount(tokenId);
                
                await nft.connect(owner).adminTransfer(tokenId, attacker.address);
                
                const afterResaleCount = await nft.getResaleCount(tokenId);
                const newOwner = await nft.ownerOf(tokenId);
                
                expect(afterResaleCount).to.equal(beforeResaleCount);
                expect(newOwner.toLowerCase()).to.equal(attacker.address.toLowerCase());
            });

            it("adminTransfer reverts for non-admin callers", async function() {
                const tokenId = 0;
                await expect(nft.connect(user).adminTransfer(tokenId, attacker.address))
                    .to.be.revertedWithCustomError(nft, "NotAdmin");
            });

            it("adminTransfer reverts for used tickets", async function() {
                const tokenId = 0;
                await nft.connect(organizer).grantEventValidator(1, validator.address);
                await nft.connect(validator).markTicketUsed(tokenId);
                
                await expect(nft.connect(owner).adminTransfer(tokenId, attacker.address))
                    .to.be.revertedWithCustomError(nft, "TicketUsedAlready");
            });
        });

        describe("returnFromEscrow() - Marketplace Returns", function() {
            beforeEach(async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                await nft.connect(organizer).mintTickets(1, user.address, 1, 0, 0);
                await nft.connect(user).approve(await marketplace.getAddress(), 0);
                await marketplace.connect(user).listTicket(0, ethers.parseEther("0.1"));
            });

            it("returnFromEscrow called by marketplace works", async function() {
                const tokenId = 0;
                const beforeResaleCount = await nft.getResaleCount(tokenId);
                const beforeOwner = await nft.ownerOf(tokenId);
                
                // Marketplace should own the token during listing
    // Change line ~78
    expect(beforeOwner.toLowerCase()).to.equal((await marketplace.getAddress()).toLowerCase());            
                await marketplace.connect(user).cancelListing(tokenId);
                
                const afterOwner = await nft.ownerOf(tokenId);
                const afterResaleCount = await nft.getResaleCount(tokenId);
                
                expect(afterOwner.toLowerCase()).to.equal(user.address.toLowerCase());
                expect(afterResaleCount).to.equal(beforeResaleCount);
            });

            it("returnFromEscrow reverts when called by non-marketplace", async function() {
                const tokenId = 0;
                await expect(nft.connect(user).returnFromEscrow(tokenId, user.address))
                    .to.be.revertedWithCustomError(nft, "OnlyMarketplace");
            });
        });

        describe("setMaxResalePrice() and getEffectiveMaxResalePrice()", function() {
            let tokenId;
            
            beforeEach(async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                await nft.connect(organizer).mintTickets(1, user.address, 1, 0, ethers.parseEther("1.0"));
                tokenId = 0;
            });

            it("setMaxResalePrice() respects organizer cap", async function() {
                // Organizer cap is 1.0 ETH from mintTickets
                await expect(nft.connect(user).setMaxResalePrice(tokenId, ethers.parseEther("1.5")))
                    .to.be.revertedWithCustomError(nft, "PriceExceedsCap");
                
                await nft.connect(user).setMaxResalePrice(tokenId, ethers.parseEther("0.5"));
                const effective = await nft.getEffectiveMaxResalePrice(tokenId);
                expect(effective).to.equal(ethers.parseEther("0.5"));
            });

            it("getEffectiveMaxResalePrice returns organizer cap when user cap is 0", async function() {
                const cap = await nft.getEffectiveMaxResalePrice(tokenId);
                expect(cap).to.equal(ethers.parseEther("1.0"));
            });

            it("getEffectiveMaxResalePrice returns user cap when lower than organizer cap", async function() {
                await nft.connect(user).setMaxResalePrice(tokenId, ethers.parseEther("0.3"));
                const effective = await nft.getEffectiveMaxResalePrice(tokenId);
    // Change line ~123
    expect(effective).to.equal(ethers.parseEther("0.3"));
            });
        });

        describe("pause() and unpause() - Emergency Stop", function() {
            beforeEach(async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
            });

            it("pause() stops minting operations", async function() {
                await nft.connect(owner).pause();
                await expect(nft.connect(organizer).mintTickets(1, user.address, 1, 0, 0))
                    .to.be.reverted;
            });

            it("pause() stops marketplace transfers", async function() {
                await nft.connect(organizer).mintTickets(1, user.address, 1, 0, 0);
                const tokenId = 0;
                await nft.connect(user).approve(await marketplace.getAddress(), tokenId);
                await marketplace.connect(user).listTicket(tokenId, ethers.parseEther("0.1"));
                
                await nft.connect(owner).pause();
                
                await expect(marketplace.connect(attacker).buyTicket(tokenId, { value: ethers.parseEther("0.1") }))
                    .to.be.reverted;
            });

            it("unpause() restores operations", async function() {
                await nft.connect(owner).pause();
                await nft.connect(owner).unpause();
                
                await expect(nft.connect(organizer).mintTickets(1, user.address, 1, 0, 0))
                    .to.not.be.reverted;
            });

            it("non-admin cannot pause", async function() {
                await expect(nft.connect(user).pause())
                    .to.be.revertedWithCustomError(nft, "NotAdmin");
            });
        });

        describe("Edge Cases and Negative Scenarios", function() {
            it("mintTickets reverts when count is 0", async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                await expect(nft.connect(organizer).mintTickets(1, user.address, 0, 0, 0))
                    .to.be.revertedWith("count=0");
            });

            it("mintTickets reverts when minting to zero address", async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                await expect(nft.connect(organizer).mintTickets(1, ethers.ZeroAddress, 1, 0, 0))
                    .to.be.revertedWithCustomError(nft, "InvalidAddress");
            });

            it("cancelListing reverts when listing is not active", async function() {
                await expect(marketplace.connect(user).cancelListing(999))
                    .to.be.revertedWith("!active");
            });

            it("buyTicket reverts with insufficient value", async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                await nft.connect(organizer).mintTickets(1, user.address, 1, 0, 0);
                await nft.connect(user).approve(await marketplace.getAddress(), 0);
                await marketplace.connect(user).listTicket(0, ethers.parseEther("0.5"));
                
                await expect(marketplace.connect(attacker).buyTicket(0, { value: ethers.parseEther("0.4") }))
                    .to.be.revertedWith("value!");
            });

            it("cannot list already used ticket", async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                await nft.connect(organizer).mintTickets(1, user.address, 1, 0, 0);
                await nft.connect(organizer).grantEventValidator(1, validator.address);
                await nft.connect(validator).markTicketUsed(0);
                
                await expect(marketplace.connect(user).listTicket(0, ethers.parseEther("0.1")))
                    .to.be.revertedWith("unusable");
            });
        });

        describe("Concurrent Operations", function() {
            it("mintTickets with multiple tickets emits events for each", async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                const tx = await nft.connect(organizer).mintTickets(1, user.address, 5, 0, 0);
                const receipt = await tx.wait();
                
                const mintEvents = receipt.logs.filter(log => 
                    log.fragment && log.fragment.name === "TicketMinted"
                );
                expect(mintEvents.length).to.equal(5);
            });

            it("event counter increments correctly with multiple mints", async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                await nft.connect(organizer).mintTickets(1, user.address, 3, 0, 0);
                const tokenIds = [];
                for (let i = 0; i < 3; i++) {
                    try {
                        await nft.ownerOf(i);
                        tokenIds.push(i);
                    } catch {}
                }
                expect(tokenIds.length).to.equal(3);
            });
            
        });

        describe("listTicketsBatch", function() {
            it("lists multiple tokens in one transaction", async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                await nft.connect(organizer).mintTickets(1, user.address, 5, 0, 0);
                await nft.connect(user).setApprovalForAll(await marketplace.getAddress(), true);

                const ids = [0, 1, 2];
                const prices = ids.map(() => ethers.parseEther("0.1"));
                await marketplace.connect(user).listTicketsBatch(ids, prices);

                for (let i = 0; i < ids.length; i++) {
                    const L = await marketplace.listings(ids[i]);
                    expect(L.active).to.equal(true);
                    expect(L.price).to.equal(prices[i]);
                }
            });

            it("reverts when batch exceeds MAX_LIST_BATCH", async function() {
                await nft.connect(organizer).createEvent(1, 2000, 3, 0);
                await nft.connect(organizer).mintTickets(1, user.address, 151, 0, 0);
                await nft.connect(user).setApprovalForAll(await marketplace.getAddress(), true);

                const ids = Array.from({ length: 151 }, (_, i) => i);
                const prices = ids.map(() => ethers.parseEther("0.01"));
                await expect(marketplace.connect(user).listTicketsBatch(ids, prices)).to.be.revertedWith(
                    "batch max"
                );
            });

            it("reverts on tokenIds/prices length mismatch", async function() {
                await nft.connect(organizer).createEvent(1, 100, 3, 0);
                await nft.connect(organizer).mintTickets(1, user.address, 2, 0, 0);
                await nft.connect(user).setApprovalForAll(await marketplace.getAddress(), true);

                await expect(
                    marketplace.connect(user).listTicketsBatch([0, 1], [ethers.parseEther("0.1")])
                ).to.be.revertedWith("len!");
            });
        });

// ==================== OPTIONAL COVERAGE TESTS ====================
describe("Event Info and Queries", function() {
    it("getEventId returns correct event for token", async function() {
        await nft.connect(organizer).createEvent(5, 100, 3, 0);
        await nft.connect(organizer).mintTickets(5, user.address, 1, 0, 0);
        const eventId = await nft.getEventId(0);
        expect(eventId).to.equal(5);
    });
    
    it("eventInfo mapping returns correct event data", async function() {
        const endTime = Math.floor(Date.now()/1000) + 86400;
        await nft.connect(organizer).createEvent(6, 50, 2, endTime);
        
        // Use the public mapping 'eventInfo' (not getEventInfo)
        const info = await nft.eventInfo(6);
        
        // Return order: [organizer, maxTickets, ticketsMinted, endTime, active]
        expect(info[1]).to.equal(50);           // maxTickets
        expect(info[2]).to.equal(0);            // ticketsMinted
        expect(info[3]).to.equal(endTime);      // endTime
        expect(info[4]).to.be.true;             // active
    });
    
    it("isEventActive returns correct status", async function() {
        await nft.connect(organizer).createEvent(7, 100, 3, 0);
        const isActive = await nft.isEventActive(7);
        expect(isActive).to.be.true;
        
        await nft.connect(organizer).cancelEvent(7);
        const isActiveAfterCancel = await nft.isEventActive(7);
        expect(isActiveAfterCancel).to.be.false;
    });
});

describe("totalMinted()", function() {
    it("returns correct total minted count", async function() {
        await nft.connect(organizer).createEvent(1, 100, 3, 0);
        await nft.connect(organizer).mintTickets(1, user.address, 5, 0, 0);
        const total = await nft.totalMinted();
        expect(total).to.equal(5);
    });
});

describe("batchCancelListings and cancelListingsForCancelledEvent", function() {
    beforeEach(async function() {
        await nft.connect(organizer).createEvent(1, 100, 3, 0);
        await nft.connect(organizer).mintTickets(1, user.address, 2, 0, 0);
        await nft.connect(user).setApprovalForAll(await marketplace.getAddress(), true);
        await marketplace.connect(user).listTicketsBatch(
            [0, 1],
            [ethers.parseEther("0.1"), ethers.parseEther("0.2")]
        );
    });

    it("batchCancelListings returns NFTs to seller", async function() {
        await marketplace.connect(user).batchCancelListings([0, 1]);
        expect(await nft.ownerOf(0)).to.equal(user.address);
        expect(await nft.ownerOf(1)).to.equal(user.address);
        const L0 = await marketplace.listings(0);
        expect(L0.active).to.equal(false);
    });

    it("cancelListingsForCancelledEvent returns NFTs after event cancel (organizer)", async function() {
        await nft.connect(organizer).cancelEvent(1);
        await marketplace.connect(organizer).cancelListingsForCancelledEvent(1, [0, 1]);
        expect(await nft.ownerOf(0)).to.equal(user.address);
        expect(await nft.ownerOf(1)).to.equal(user.address);
    });

    it("cancelListingsForCancelledEvent works for NFT DEFAULT_ADMIN", async function() {
        await nft.connect(organizer).cancelEvent(1);
        await marketplace.connect(owner).cancelListingsForCancelledEvent(1, [0, 1]);
        expect(await nft.ownerOf(0)).to.equal(user.address);
    });

    it("cancelListingsForCancelledEvent reverts when event still active", async function() {
        await expect(marketplace.connect(organizer).cancelListingsForCancelledEvent(1, [0])).to.be.revertedWith(
            "event active"
        );
    });

    it("batchCancelListings reverts when batch includes another seller's listing", async function() {
        await nft.connect(organizer).mintTickets(1, attacker.address, 1, 0, 0);
        const tid = 2;
        await nft.connect(attacker).setApprovalForAll(await marketplace.getAddress(), true);
        await marketplace.connect(attacker).listTicket(tid, ethers.parseEther("0.05"));
        await expect(marketplace.connect(user).batchCancelListings([0, tid])).to.be.revertedWith("!seller");
    });

    it("updateListingPrice changes price without incrementing resaleCount", async function() {
        const rcBefore0 = await nft.getResaleCount(0);
        const rcBefore1 = await nft.getResaleCount(1);
        await marketplace.connect(user).updateListingPrice(0, ethers.parseEther("0.15"));
        const L = await marketplace.listings(0);
        expect(L.price).to.equal(ethers.parseEther("0.15"));
        expect(await nft.getResaleCount(0)).to.equal(rcBefore0);
        expect(await nft.getResaleCount(1)).to.equal(rcBefore1);
    });

    it("updateListingsPricesBatch updates multiple listings", async function() {
        await marketplace
            .connect(user)
            .updateListingsPricesBatch([0, 1], [ethers.parseEther("0.11"), ethers.parseEther("0.22")]);
        const L0 = await marketplace.listings(0);
        const L1 = await marketplace.listings(1);
        expect(L0.price).to.equal(ethers.parseEther("0.11"));
        expect(L1.price).to.equal(ethers.parseEther("0.22"));
    });
});
    });
