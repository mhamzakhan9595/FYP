import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useSearchParams, useParams, useLocation, Link, NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, marketplaceAPI, ticketsAPI } from '../services/api.js';
import blockchainService, {
  MARKETPLACE_MAX_CANCEL_BATCH,
  MARKETPLACE_MAX_PRICE_UPDATE_BATCH,
  MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH,
} from '../services/blockchain.js';
import { sanitizeText } from '../utils/formValidation.js';
import { enrichListingsWithMarketStatus } from '../utils/listingMarketStatus.js';
import {
  formatEffectiveListingPriceCap,
  formatMaxResalesAllowed,
} from '../utils/marketplaceDisplay.js';
import { txBannerMessage, readableError } from '../utils/feedback.js';
import { useMarketplaceChrome } from '../hooks/useMarketplaceChrome.js';
import {
  Wallet,
  Store,
  CheckCircle2,
  RefreshCw,
  Search,
  Zap,
  User,
  Trash2,
  ShoppingBag,
  Eye,
  ShieldCheck,
  MapPin,
  Sparkles,
  TrendingUp,
  CircleDollarSign,
} from 'lucide-react';
import "../AvailableEvents.css";
import "../Common.css";
import "../TicketDesignSystem.css";
import "../ResaleDiscovery.css";
import ResaleBenchmarkCard from './ui/ResaleBenchmarkCard';
import {
  getDefaultBrowseFilters,
  countAdvancedFilterDrift,
} from '../utils/marketplaceBrowseFilters.js';
import MarketplaceBrowseToolbar, {
  listingSortIsAdvanced,
} from './marketplace/MarketplaceBrowseToolbar.jsx';
import DiscoveryEventRail from './ui/DiscoveryEventRail';
import MarketplaceDiscoveryContinuity from './ui/MarketplaceDiscoveryContinuity';
import { buildExpandingEventCardItem } from '../utils/eventCardPresentation.js';
import MarketplaceInsightsPanel from './ui/MarketplaceInsightsPanel';
import ListingBatchPriceModal from './ListingBatchPriceModal.jsx';
import MarketplaceBatchGasConfirmModal from './ui/MarketplaceBatchGasConfirmModal.jsx';
import MarketplacePulseStrip from './ui/MarketplacePulseStrip';
const BrowseListings = ({
  lockedEventId: lockedEventProp,
  myListingsOnly,
  forcedListingType,
  showSegmentChooser = false,
  pastMemoriesMode = false,
} = {}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const routeParams = useParams();
  const lockedEventId = lockedEventProp ?? routeParams.eventId ?? searchParams.get('eventId') ?? null;
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeListingAction, setActiveListingAction] = useState(null);
  /** My Listings: multi-select for batchCancelListings */
  const [listingManageSelection, setListingManageSelection] = useState(() => new Set());
  const [priceModalOpen, setPriceModalOpen] = useState(false);
  const [priceModalBusy, setPriceModalBusy] = useState(false);
  const [priceBatchSupported, setPriceBatchSupported] = useState(true);
  const [priceBatchGasOpen, setPriceBatchGasOpen] = useState(false);
  const [priceBatchGasData, setPriceBatchGasData] = useState(null);
  const [realBalance, setRealBalance] = useState('');
  const initialHighlight =
    searchParams.get('tokenId') || searchParams.get('listing') || '';
  const [search, setSearch] = useState(initialHighlight);
  const [sortBy, setSortBy] = useState(() =>
    myListingsOnly || pastMemoriesMode ? 'newest' : 'recommended'
  );
  const defaultFilters = useMemo(
    () => getDefaultBrowseFilters(myListingsOnly, forcedListingType),
    [myListingsOnly, forcedListingType]
  );
  const [filters, setFilters] = useState(() =>
    getDefaultBrowseFilters(myListingsOnly, forcedListingType)
  );
  const [lockedEventTitle, setLockedEventTitle] = useState('');
  const [selectedEventKey, setSelectedEventKey] = useState('');
  const [pastEventsCatalog, setPastEventsCatalog] = useState([]);
  const isResaleChooserPage = Boolean(
    !myListingsOnly && showSegmentChooser && !forcedListingType && !lockedEventId
  );
  const discoveryMode = pastMemoriesMode || myListingsOnly ? 'managed' : 'public';
  const benchmarkScopeEffective = useMemo(() => {
    if (forcedListingType) return forcedListingType;
    return filters.listingType === 'all' ? 'all' : filters.listingType;
  }, [forcedListingType, filters.listingType]);
  const isEventResultPage = Boolean(!myListingsOnly && forcedListingType && lockedEventId);
  const isMyListingsEventPage = Boolean(myListingsOnly && lockedEventId);
  const isMarketplaceRoute = location.pathname.startsWith('/marketplace');
  const { mergeChrome } = useMarketplaceChrome();

  const browseChrome = useMemo(() => {
    let title;
    let subtitle = null;
    let backFallback = '/marketplace';

    if (myListingsOnly) {
      if (lockedEventId) {
        title = lockedEventTitle || '';
        backFallback = '/marketplace/my-listings';
      } else {
        title = '';
      }
    } else if (pastMemoriesMode) {
      if (lockedEventId) {
        title = `Past memories${lockedEventTitle ? ` · ${lockedEventTitle}` : ''}`;
        backFallback = '/marketplace/browse/memories';
      } else {
        title = 'Past event memories';
        backFallback = '/marketplace/browse';
      }
    } else if (lockedEventId) {
      title = `Buy tickets${lockedEventTitle ? ` · ${lockedEventTitle}` : ''}`;
      if (forcedListingType === 'official') backFallback = '/marketplace/browse/official';
      else if (forcedListingType === 'resale') backFallback = '/marketplace/browse/resale';
      else backFallback = '/marketplace/browse';
    } else if (forcedListingType === 'official') {
      title = 'Official inventory';
      subtitle = 'Primary listings from organizers';
      backFallback = '/marketplace/browse';
    } else if (forcedListingType === 'resale') {
      title = 'Community resale';
      subtitle = 'Peer-to-peer verified listings';
      backFallback = '/marketplace/browse';
    } else {
      title = '';
      subtitle = null;
    }

    const showBack = Boolean(lockedEventId);
    return { title, subtitle, backFallback, showBack };
  }, [
    myListingsOnly,
    pastMemoriesMode,
    lockedEventId,
    lockedEventTitle,
    forcedListingType,
  ]);

  useEffect(() => {
    mergeChrome(browseChrome);
  }, [browseChrome, mergeChrome]);

  useEffect(() => {
    fetchListings();
    checkBalance();
  }, []);

  useEffect(() => {
    const t = searchParams.get('tokenId') || searchParams.get('listing');
    if (t != null && String(t).length > 0) setSearch(String(t));
  }, [location.search, searchParams]);

  useEffect(() => {
    if (!myListingsOnly) return;
    if (!user?.wallet) {
      navigate('/connect?from=/marketplace/my-listings');
    }
  }, [myListingsOnly, user?.wallet, navigate]);

  useEffect(() => {
    if (!lockedEventId) {
      setLockedEventTitle('');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await eventsAPI.getEventById(lockedEventId);
        const ev = res?.event ?? res;
        if (!cancelled && ev?.name) setLockedEventTitle(ev.name);
      } catch {
        if (!cancelled) setLockedEventTitle('');
      }
    })();
    return () => { cancelled = true; };
  }, [lockedEventId]);

  useEffect(() => {
    if (!forcedListingType) return;
    setFilters((prev) => ({ ...prev, listingType: forcedListingType }));
  }, [forcedListingType]);

  useEffect(() => {
    if (!isEventResultPage) return;
    setSearch('');
    setSortBy('newest');
    setSelectedEventKey('');
    setFilters({
      ...defaultFilters,
      listingType: forcedListingType || 'all',
      verifiedOnly: true,
      activeOnly: true,
      maxPremiumPercent: 1000,
    });
  }, [isEventResultPage, forcedListingType, lockedEventId]);

  const checkBalance = async () => {
    if (isMarketplaceRoute) return;
    try {
      if (user?.wallet) {
        const balance = await blockchainService.getRealBalance();
        setRealBalance(balance);
      }
    } catch (error) {
      console.error('Error checking balance:', error);
    }
  };

  const fetchListings = async () => {
    try {
      setLoading(true);

      // When viewing \"My listings\", mirror the Sell page logic:
      // derive listings from owned tickets + on-chain checks so counts stay identical.
      if (myListingsOnly && user?.wallet) {
        const [ticketsResponse, eventsResponse] = await Promise.all([
          ticketsAPI.getOwnedTickets(user.wallet),
          eventsAPI.getEvents(),
        ]);

        const userTickets = ticketsResponse.tickets || [];
        const eventMap = {};
        (eventsResponse.events || []).forEach((event) => {
          eventMap[String(event.eventId)] = event;
        });

        const myOnChainListings = [];
        for (const ticket of userTickets) {
          try {
            const isListed = await blockchainService.isListed(ticket.tokenId);
            if (!isListed) continue;
            const onChainListing = await blockchainService.getListing(ticket.tokenId);
            const resolvedEventId =
              ticket.eventId ?? (await blockchainService.getEventId(ticket.tokenId).catch(() => null));
            const eventDetails = eventMap[String(resolvedEventId)] || {};

            myOnChainListings.push({
              tokenId: ticket.tokenId,
              seller: user.wallet,
              price: onChainListing.price,
              active: onChainListing.active,
              eventId: resolvedEventId,
              eventName: eventDetails.name || null,
              eventVenue: eventDetails.venue || null,
              eventDate: eventDetails.date || null,
              eventOrganizer: eventDetails.organizer || null,
              eventFaceValueEth: eventDetails.ticketPrice ?? null,
              organizerMaxListingEth: eventDetails.maxResalePrice ?? null,
              coverImageUrl: eventDetails.coverImageUrl || '',
              category: eventDetails.category || '',
              visualMood: eventDetails.visualMood || '',
              maxTickets: eventDetails.maxTickets ?? null,
              verified: true,
              onChainData: onChainListing,
              createdAt: onChainListing.createdAt || ticket.createdAt,
            });
          } catch (error) {
            console.error(`Error loading my listing for token ${ticket.tokenId}:`, error);
          }
        }

        const enrichedMine = await enrichListingsWithMarketStatus(
          myOnChainListings,
          blockchainService,
          { concurrency: 6 }
        );
        setListings(enrichedMine);
        return;
      }

      // Default marketplace view: API listings + on-chain verification.
      const [listingsResponse, eventsResponse] = await Promise.all([
        marketplaceAPI.getListings(true),
        eventsAPI.getEvents(),
      ]);
      const now = new Date();
      const pastEvents = (eventsResponse.events || []).filter((event) => new Date(event.date) <= now);
      setPastEventsCatalog(pastEvents);
      const eventMap = {};
      (eventsResponse.events || []).forEach((event) => {
        eventMap[String(event.eventId)] = event;
      });

      const rawListings = listingsResponse.listings || [];
      const verifiedListings = [];
      /** Parallel RPC in small chunks so Browse loads quickly after the DB snapshot responds. */
      const ON_CHAIN_CHUNK = 16;
      for (let off = 0; off < rawListings.length; off += ON_CHAIN_CHUNK) {
        const chunk = rawListings.slice(off, off + ON_CHAIN_CHUNK);
        const batch = await Promise.all(
          chunk.map(async (listing) => {
            try {
              const cachedOnChain = listing.blockchainVerified || null;
              const directOnChain = await blockchainService.getListing(listing.tokenId).catch(() => null);
              const onChainListing = directOnChain || cachedOnChain;
              const isActive = Boolean(onChainListing?.active ?? listing.active);
              if (!isActive) return null;

              const resolvedEventId =
                listing.eventId ?? (await blockchainService.getEventId(listing.tokenId).catch(() => null));
              const eventDetails = eventMap[String(resolvedEventId)] || {};
              return {
                ...listing,
                eventId: resolvedEventId,
                eventName: listing.eventName || eventDetails.name || null,
                eventVenue: listing.eventVenue || eventDetails.venue || null,
                eventDate: listing.eventDate || eventDetails.date || null,
                eventOrganizer: eventDetails.organizer || listing.organizer || null,
                eventFaceValueEth: eventDetails.ticketPrice ?? listing.eventFaceValueEth ?? null,
                organizerMaxListingEth: eventDetails.maxResalePrice ?? listing.organizerMaxListingEth ?? null,
                coverImageUrl: eventDetails.coverImageUrl || listing.coverImageUrl || '',
                category: eventDetails.category || listing.category || '',
                visualMood: eventDetails.visualMood || listing.visualMood || '',
                maxTickets: eventDetails.maxTickets ?? listing.maxTickets ?? null,
                verified: true,
                onChainData: onChainListing || { active: listing.active },
              };
            } catch (error) {
              console.error(`Error verifying listing ${listing.tokenId}:`, error);
              if (listing.active) {
                return {
                  ...listing,
                  verified: false,
                  onChainData: { active: true },
                };
              }
              return null;
            }
          })
        );
        batch.forEach((row) => {
          if (row != null) verifiedListings.push(row);
        });
      }

      const enriched = await enrichListingsWithMarketStatus(verifiedListings, blockchainService, {
        concurrency: 6,
      });
      setListings(enriched);
    } catch (error) {
      console.error('Error fetching listings:', error);
      setError('Could not load marketplace listings. Try refreshing the page.');
    } finally {
      setLoading(false);
    }
  };

  const handleBuyTicket = async (listing) => {
    if (!user?.wallet) {
      setError('Please connect your wallet first.');
      navigate(`/connect?from=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }

    if (listing.marketStatus && !listing.marketStatus.canBuy) {
      setError(
        listing.marketStatus.buyerHint ||
          'This listing cannot be purchased. The seller may need to cancel a stale escrow listing.'
      );
      return;
    }

    // Prevent self-purchase
    if (user.wallet.toLowerCase() === listing.seller.toLowerCase()) {
      setError('You cannot buy your own listed ticket.');
      return;
    }

    const listingDate = listing.eventDate ? new Date(listing.eventDate) : null;
    const isPastEventListing = listingDate ? listingDate <= new Date() : false;
    if (isPastEventListing) {
      const proceed = window.confirm(
        'This is a past-event ticket and cannot be used for event entry. It is for memory/collectible purpose only. Continue purchase?'
      );
      if (!proceed) return;
    }

    try {
      setLoading(true);
      setActiveListingAction(listing.tokenId);
      setError('');
      setSuccess('');

      const usableOnChain = await blockchainService.isTicketUsable(listing.tokenId);
      if (!usableOnChain) {
        setError(
          'This ticket cannot be purchased: it is not usable on-chain (event may be cancelled or ended, ticket redeemed, or max resales reached). Cancel stale listings if your NFT is stuck in escrow.'
        );
        setLoading(false);
        setActiveListingAction(null);
        return;
      }

      // Check resale limits
      const currentResaleCount = await blockchainService.getResaleCount(listing.tokenId);
      const maxResales = await blockchainService.getMaxResales(listing.tokenId);
      
      if (currentResaleCount >= maxResales) {
        setError(`Ticket has reached maximum resales (${maxResales}).`);
        setLoading(false);
        setActiveListingAction(null);
        return;
      }

      // REAL BLOCKCHAIN PURCHASE
      const result = await blockchainService.buyTicket(listing.tokenId, listing.price);

      if (result.success) {
        setSuccess(txBannerMessage('Purchase complete.', result.transactionHash));
        
        setTimeout(() => {
          fetchListings();
          checkBalance();
        }, 3000);
      } else {
        setError(readableError(result.error, 'Purchase could not be completed.'));
      }
    } catch (error) {
      console.error('Error buying ticket:', error);
      setError(readableError(error, 'Purchase could not be completed.'));
    } finally {
      setLoading(false);
      setActiveListingAction(null);
    }
  };

  const openPriceModalForSelection = async () => {
    if (listingManageSelection.size === 0) {
      setError('Select at least one listing.');
      return;
    }
    setError('');
    setPriceBatchSupported(await blockchainService.supportsMarketplacePriceUpdate());
    setPriceModalOpen(true);
  };

  const closePriceBatchGasModal = () => {
    setPriceBatchGasOpen(false);
    setPriceBatchGasData(null);
  };

  const handlePriceModalPrepareBatch = async (pairs) => {
    setPriceModalBusy(true);
    setError('');
    setSuccess('');
    try {
      const ids = pairs.map((p) => p.tokenId);
      const prices = pairs.map((p) => p.price);
      const res = await blockchainService.previewBulkUpdateListingPricesGas(ids, prices);
      if (!res.ok) {
        setError(readableError(res.error, 'Could not prepare the batch price update.'));
        return;
      }
      const { ok: _ok, ...preview } = res;
      setPriceBatchGasData({ pairs, preview });
      setPriceModalOpen(false);
      setPriceBatchGasOpen(true);
    } catch (e) {
      setError(readableError(e, 'Could not prepare the batch price update.'));
    } finally {
      setPriceModalBusy(false);
    }
  };

  const handlePriceBatchGasConfirmExecute = async () => {
    if (!priceBatchGasData?.pairs) return;
    const { pairs } = priceBatchGasData;
    closePriceBatchGasModal();
    setPriceModalBusy(true);
    setError('');
    setSuccess('');
    try {
      const ids = pairs.map((p) => p.tokenId);
      const prices = pairs.map((p) => p.price);
      const r = await blockchainService.updateListingsPricesBatchChunked(ids, prices, (cur, tot) => {
        setSuccess(`Price update batch ${cur}/${tot}…`);
      });
      if (!r.success) {
        setError(readableError(r.error, 'Batch price update could not be completed.'));
        await fetchListings();
        return;
      }
      setSuccess(`Updated prices (${r.batchCount} transaction(s)).`);
      setListingManageSelection(new Set());
      await fetchListings();
    } finally {
      setPriceModalBusy(false);
    }
  };

  const handlePriceModalSequential = async (pairs) => {
    setPriceModalBusy(true);
    setError('');
    setSuccess('');
    try {
      const r = await blockchainService.updateListingPricesSequential(pairs, (i, tot, tid) => {
        setSuccess(`Price update ${i}/${tot} (ticket #${tid})…`);
      });
      await fetchListings();
      if (r.failed.length > 0) {
        setError(
          `Updated ${r.succeeded.length}; failed ${r.failed.length}: ${r.failed.map((f) => `#${f.tokenId} ${f.error}`).join('; ')}`
        );
        return;
      }
      setSuccess(`Updated ${r.succeeded.length} listing(s).`);
      setPriceModalOpen(false);
      setListingManageSelection(new Set());
    } finally {
      setPriceModalBusy(false);
    }
  };

  const handleBatchDelistMine = async () => {
    const ids = [...listingManageSelection].map(Number).filter((n) => Number.isFinite(n));
    if (ids.length === 0) {
      setError('Select at least one listing.');
      return;
    }
    try {
      setLoading(true);
      setError('');
      setSuccess('');
      const r = await blockchainService.batchCancelListingsChunked(ids, (cur, tot) => {
        setSuccess(`Delist batch ${cur} / ${tot}…`);
      });
      if (!r.success) {
        setError(readableError(r.error, 'Batch delist could not be completed.'));
        return;
      }
      setSuccess(`Delisted in ${r.batchCount} transaction(s).`);
      setListingManageSelection(new Set());
      await fetchListings();
    } catch (e) {
      setError(readableError(e, 'Batch delist could not be completed.'));
    } finally {
      setLoading(false);
    }
  };

  const handleCancelListing = async (tokenId) => {
    try {
      setLoading(true);
      setActiveListingAction(tokenId);
      setError('');
      setSuccess('');
      
      const result = await blockchainService.cancelListing(tokenId);
      
      if (result.success) {
        setSuccess(txBannerMessage('Listing cancelled.', result.transactionHash));
        setTimeout(() => fetchListings(), 3000);
      } else {
        setError(readableError(result.error, 'Could not cancel the listing.'));
      }
    } catch (error) {
      console.error('Cancel error:', error);
      setError(readableError(error, 'Could not cancel the listing.'));
    } finally {
      setLoading(false);
      setActiveListingAction(null);
    }
  };

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const formatPrice = (price) => {
    return parseFloat(price).toFixed(4);
  };

  const enrichListing = (listing) => {
    const basePrice = parseFloat(
      listing.eventFaceValueEth ?? listing.eventBasePrice ?? listing.ticketPrice ?? listing.basePrice ?? 0
    );
    const listingPrice = parseFloat(listing.price || 0);
    const resaleCount = Number(listing.resaleCount || 0);
    const sellerRole = listing.sellerRole || (
      listing.eventOrganizer &&
      listing.seller &&
      listing.eventOrganizer.toLowerCase() === listing.seller.toLowerCase()
        ? 'organizer'
        : 'user'
    );
    const listingType = (sellerRole === 'organizer' || sellerRole === 'admin') && resaleCount === 0
      ? 'official'
      : 'resale';
    const premiumPercent = basePrice > 0
      ? ((listingPrice - basePrice) / basePrice) * 100
      : null;
    const premiumLabel = premiumPercent == null
      ? 'Base unavailable'
      : premiumPercent > 30
        ? 'High premium'
        : premiumPercent >= -5
          ? 'At/Fair price'
          : 'Discount';

    return {
      ...listing,
      sellerRole,
      listingType,
      basePrice,
      premiumPercent,
      premiumLabel,
      isHighPremium: premiumPercent != null && premiumPercent > 30,
    };
  };

  const filteredListings = listings.map(enrichListing).filter(listing => {
    const matchesSearch = search === '' || 
      listing.tokenId.toString().includes(search) ||
      listing.eventName?.toLowerCase().includes(search.toLowerCase()) ||
      formatAddress(listing.seller).toLowerCase().includes(search.toLowerCase());
    
    const price = parseFloat(listing.price);
    const inPriceRange = price >= filters.priceRange[0] && price <= filters.priceRange[1];
    
    const isVerified = !filters.verifiedOnly || listing.verified;
    const isActive = !filters.activeOnly || listing.onChainData?.active;

    const matchEvent =
      !lockedEventId ||
      String(listing.eventId ?? '') === String(lockedEventId);
    const matchMine =
      !myListingsOnly ||
      Boolean(
        user?.wallet &&
        listing.seller &&
        listing.seller.toLowerCase() === user.wallet.toLowerCase()
      );
    const activeListingType = forcedListingType || filters.listingType;
    const matchListingType =
      activeListingType === 'all' || listing.listingType === activeListingType;
    const matchPremium =
      listing.premiumPercent == null || listing.premiumPercent <= Number(filters.maxPremiumPercent);
    const listingDate = listing.eventDate ? new Date(listing.eventDate) : null;
    const isPastEventListing = listingDate ? listingDate <= new Date() : false;
    const matchTimeline = myListingsOnly
      ? true
      : pastMemoriesMode
        ? isPastEventListing
        : !isPastEventListing;
    
    return matchesSearch && inPriceRange && isVerified && isActive && matchEvent && matchMine && matchListingType && matchPremium && matchTimeline;
  }).sort((a, b) => {
    const priceA = parseFloat(a.price);
    const priceB = parseFloat(b.price);
    const timeA = new Date(a.createdAt || a.updatedAt || a.eventDate || 0).getTime();
    const timeB = new Date(b.createdAt || b.updatedAt || b.eventDate || 0).getTime();
    const eventTime = (l) => {
      const t = new Date(l.eventDate || 0).getTime();
      return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
    };
    const now = Date.now();
    switch (sortBy) {
      case 'price-low':
        return priceA - priceB;
      case 'price-high':
        return priceB - priceA;
      case 'newest':
        return timeB - timeA;
      case 'oldest':
        return timeA - timeB;
      case 'event-soon': {
        const d = eventTime(a) - eventTime(b);
        return d !== 0 ? d : timeB - timeA;
      }
      case 'recommended': {
        if (pastMemoriesMode) {
          const ea = eventTime(a);
          const eb = eventTime(b);
          const invA = ea === Number.POSITIVE_INFINITY;
          const invB = eb === Number.POSITIVE_INFINITY;
          if (invA !== invB) return invA ? 1 : -1;
          if (ea !== eb) return eb - ea;
          return timeB - timeA;
        }
        const rank = (l) => {
          const et = eventTime(l);
          if (et === Number.POSITIVE_INFINITY) return 2;
          if (et > now) return 0;
          return 1;
        };
        const ra = rank(a);
        const rb = rank(b);
        if (ra !== rb) return ra - rb;
        if (ra === 0) return eventTime(a) - eventTime(b);
        return timeB - timeA;
      }
      default:
        return timeB - timeA;
    }
  });

  const myManageableListings = useMemo(
    () =>
      filteredListings.filter(
        (l) =>
          user?.wallet &&
          l.seller &&
          user.wallet.toLowerCase() === String(l.seller).toLowerCase() &&
          l.marketStatus?.listingActive
      ),
    [filteredListings, user?.wallet]
  );

  const showListingManageToolbar =
    Boolean(user?.wallet) &&
    (myListingsOnly || (lockedEventId && myManageableListings.length > 0));

  const groupedListings = filteredListings.reduce((acc, listing) => {
    const key = `${listing.eventId ?? 'unknown'}::${listing.eventName ?? 'Unknown Event'}`;
    if (!acc[key]) {
      acc[key] = {
        eventId: listing.eventId,
        eventName: listing.eventName || `Event #${listing.eventId || 'N/A'}`,
        eventVenue: listing.eventVenue || null,
        eventDate: listing.eventDate || null,
        coverImageUrl: listing.coverImageUrl || '',
        category: listing.category || '',
        visualMood: listing.visualMood || '',
        maxTickets: listing.maxTickets ?? null,
        items: [],
      };
    }
    acc[key].items.push(listing);
    return acc;
  }, {});

  const groupedEntries = Object.entries(groupedListings);
  const selectedGroup = groupedEntries.find(([key]) => key === selectedEventKey)?.[1] || null;

  useEffect(() => {
    if (!groupedEntries.length) {
      setSelectedEventKey('');
      return;
    }
    if (selectedEventKey && !groupedListings[selectedEventKey]) {
      setSelectedEventKey('');
    }
  }, [groupedEntries.length, selectedEventKey]);

  const stats = {
    total: listings.length,
    active: listings.filter(l => l.onChainData?.active).length,
    averagePrice: listings.length > 0 
      ? (listings.reduce((sum, l) => sum + parseFloat(l.price), 0) / listings.length).toFixed(4)
      : '0'
  };

  const myResaleInsights = myListingsOnly
    ? (() => {
        const totalValue = listings.reduce((sum, l) => sum + parseFloat(l.price || 0), 0);
        const highest = listings.reduce((max, l) => Math.max(max, parseFloat(l.price || 0)), 0);
        const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
        const recentListings = listings.filter(
          (l) => l.createdAt && new Date(l.createdAt).getTime() >= sevenDaysAgo
        ).length;
        const topEventEntry = Object.entries(groupedListings).sort(
          (a, b) => (b[1].items?.length || 0) - (a[1].items?.length || 0)
        )[0];
        return {
          totalValue: totalValue.toFixed(4),
          highest: highest.toFixed(4),
          recentListings,
          eventsCount: groupedEntries.length,
          topEventName: topEventEntry?.[1]?.eventName || 'N/A',
          topEventCount: topEventEntry?.[1]?.items?.length || 0,
        };
      })()
    : null;

  const discoveryStats = (() => {
    const source = selectedGroup?.items || filteredListings;
    const official = source.filter((l) => l.listingType === 'official').length;
    const resale = source.filter((l) => l.listingType === 'resale').length;
    const highPremium = source.filter((l) => (l.premiumPercent ?? -999) > 30).length;
    const fairOrBelow = source.filter((l) => (l.premiumPercent ?? 0) <= 30).length;
    const prices = source.map((l) => parseFloat(l.price || 0)).filter((p) => Number.isFinite(p));
    const floor = prices.length ? Math.min(...prices).toFixed(4) : '0.0000';
    const ceiling = prices.length ? Math.max(...prices).toFixed(4) : '0.0000';
    return { official, resale, highPremium, fairOrBelow, floor, ceiling };
  })();

  const benchmarkPool = (selectedGroup?.items || filteredListings).filter((l) =>
    benchmarkScopeEffective === 'all' ? true : l.listingType === benchmarkScopeEffective
  );
  const benchmarkTotal = benchmarkPool.length;
  const benchmarkAvgPrice = benchmarkTotal
    ? benchmarkPool.reduce((sum, l) => sum + parseFloat(l.price || 0), 0) / benchmarkTotal
    : 0;
  const benchmarkAvgPremium = benchmarkTotal
    ? benchmarkPool.reduce((sum, l) => sum + (l.premiumPercent ?? 0), 0) / benchmarkTotal
    : 0;
  const benchmarkHighPremiumRate = benchmarkTotal
    ? (benchmarkPool.filter((l) => (l.premiumPercent ?? -999) > 30).length / benchmarkTotal) * 100
    : 0;
  const maxForBar = Math.max(1, benchmarkTotal, Math.round(benchmarkAvgPrice));

  const handleCopyResaleSnapshot = async () => {
    try {
      const text = `Resale Snapshot
Scope: ${benchmarkScopeEffective}
Listings: ${benchmarkTotal}
Floor: ${discoveryStats.floor} ETH
Ceiling: ${discoveryStats.ceiling} ETH
Avg Premium: ${benchmarkAvgPremium.toFixed(1)}%`;
      await navigator.clipboard.writeText(text);
      setSuccess('Resale snapshot copied to clipboard.');
    } catch {
      setError('Unable to copy snapshot.');
    }
  };

  const advancedFilterBadgeCount =
    countAdvancedFilterDrift(filters, defaultFilters) +
    (listingSortIsAdvanced(sortBy, discoveryMode) ? 1 : 0);
  const pulseSignals = useMemo(() => {
    const scopeLabel = myListingsOnly
      ? 'My listings scope'
      : forcedListingType === 'official'
        ? 'Official inventory scope'
        : forcedListingType === 'resale'
          ? 'Community resale scope'
          : pastMemoriesMode
            ? 'Past memories scope'
            : 'Unified marketplace scope';
    const premiumFrag =
      discoveryStats.highPremium > 0
        ? ` · ${discoveryStats.highPremium} high-premium`
        : '';
    return [
      `${filteredListings.length} listing${filteredListings.length === 1 ? '' : 's'} · ${groupedEntries.length} event${groupedEntries.length === 1 ? '' : 's'} · ${discoveryStats.official} official / ${discoveryStats.resale} resale${premiumFrag}`,
      `${scopeLabel}`,
    ];
  }, [
    filteredListings.length,
    groupedEntries.length,
    discoveryStats.official,
    discoveryStats.resale,
    discoveryStats.highPremium,
    myListingsOnly,
    forcedListingType,
    pastMemoriesMode,
  ]);

  const handleResetBrowseAll = useCallback(() => {
    setSearch('');
    setSortBy(discoveryMode === 'public' ? 'recommended' : 'newest');
    setFilters({
      ...getDefaultBrowseFilters(myListingsOnly, forcedListingType),
      listingType: forcedListingType || 'all',
    });
  }, [discoveryMode, myListingsOnly, forcedListingType]);

  const handleResetBrowseAdvanced = useCallback(() => {
    setFilters((prev) => ({
      ...prev,
      verifiedOnly: defaultFilters.verifiedOnly,
      activeOnly: defaultFilters.activeOnly,
      maxPremiumPercent: defaultFilters.maxPremiumPercent,
      priceRange: [...defaultFilters.priceRange],
    }));
    if (listingSortIsAdvanced(sortBy, discoveryMode)) {
      setSortBy(discoveryMode === 'public' ? 'recommended' : 'newest');
    }
  }, [defaultFilters, sortBy, discoveryMode]);

  const renderListingCard = (listing) => {
    const isOwnListing =
      Boolean(user?.wallet && listing.seller) &&
      user.wallet.toLowerCase() === String(listing.seller).toLowerCase();
    const ms = listing.marketStatus;
    const canPurchase = Boolean(ms?.canBuy);
    const statusVariant = ms?.variant || 'neutral';

    return (
      <div
        key={listing.tokenId}
        className={`card listing-card${ms && !canPurchase ? ' listing-card--unavailable' : ''}`}
      >
        <div className="listing-header">
          {(myListingsOnly || lockedEventId) && isOwnListing && ms?.listingActive && (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginBottom: 10,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={listingManageSelection.has(listing.tokenId)}
                onChange={() => {
                  setListingManageSelection((prev) => {
                    const next = new Set(prev);
                    if (next.has(listing.tokenId)) next.delete(listing.tokenId);
                    else next.add(listing.tokenId);
                    return next;
                  });
                }}
                disabled={loading}
              />
              Select for batch actions
            </label>
          )}
          <div className="listing-badge-row">
            <span className="listing-badge verified">
              <span className="badge-icon"><CheckCircle2 size={12} strokeWidth={1.8} aria-hidden="true" /></span>
              Verified
            </span>
            <span className={`listing-badge ${listing.listingType === 'official' ? 'status' : 'own'}`}>
              <span className="badge-icon"><ShieldCheck size={12} strokeWidth={1.8} aria-hidden="true" /></span>
              {listing.listingType === 'official' ? 'Official Seller' : 'Resale'}
            </span>
            <span className={`listing-badge market-status market-status--${statusVariant}`}>
              <span className="badge-icon"><Zap size={12} strokeWidth={1.8} aria-hidden="true" /></span>
              {ms?.labelShort || '…'}
            </span>
            {ms?.staleEscrow && (
              <span className="listing-badge market-status market-status--muted" title="NFT may be held in marketplace escrow">
                <span className="badge-icon"><Store size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                Stale escrow
              </span>
            )}
            {isOwnListing && (
              <span className="listing-badge own">
                <span className="badge-icon"><User size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                Your Listing
              </span>
            )}
          </div>

          <div className="listing-title">
            <h4 title={listing.eventName || `Event #${listing.eventId || 'N/A'}`}>
              {listing.eventName || `Event #${listing.eventId || 'N/A'}`}
            </h4>
            <div className="listing-price" title="Seller’s current listing price (marketplace ask)">
              <span className="price-value">{formatPrice(listing.price)}</span>
              <span className="price-unit">ETH</span>
            </div>
          </div>

          <p className="listing-event-venue" style={{ margin: '0 0 6px', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
            Ticket #{listing.tokenId}
            {listing.ticketType ? ` · ${listing.ticketType}` : ''}
          </p>
          <p
            className="listing-event-venue"
            style={{
              margin: '0 0 6px',
              fontSize: '0.78rem',
              color: listing.isHighPremium ? 'var(--danger-dark)' : 'var(--text-secondary)',
            }}
          >
            Event price (face value): {listing.basePrice > 0 ? `${formatPrice(listing.basePrice)} ETH` : 'N/A'} ·
            {' '}vs this ask:{' '}
            {listing.premiumPercent == null
              ? 'N/A'
              : `${listing.premiumPercent >= 0 ? '+' : ''}${listing.premiumPercent.toFixed(1)}%`} ({listing.premiumLabel})
          </p>

          <div className="listing-event-card">
            <p className="listing-event" title={listing.eventName || `Event #${listing.eventId || 'N/A'}`}>
              <span className="event-icon"><Sparkles size={12} strokeWidth={1.8} aria-hidden="true" /></span>
              <span className="listing-event-name">
                {listing.eventDate
                  ? new Date(listing.eventDate).toLocaleString()
                  : 'Date TBC'}
              </span>
            </p>
            {listing.eventVenue && (
              <p className="listing-event-venue" title={listing.eventVenue}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><MapPin size={12} strokeWidth={1.8} aria-hidden="true" /><span>{listing.eventVenue}</span></span>
              </p>
            )}
            {listing.eventOrganizer && (
              <p className="listing-event-venue" title={String(listing.eventOrganizer)}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><User size={12} strokeWidth={1.8} aria-hidden="true" /><span>Organizer {formatAddress(listing.eventOrganizer)}</span></span>
              </p>
            )}
          </div>

          <div className="listing-details">
            <div className="detail-row">
              <div className="detail-item">
                <div className="detail-label">Seller</div>
                <div className="detail-value seller-address">
                  <span className="address-icon"><User size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                  {formatAddress(listing.seller)}
                </div>
              </div>
              <div className="detail-item">
                <div className="detail-label">Listed</div>
                <div className="detail-value">
                  {listing.createdAt ? new Date(listing.createdAt).toLocaleDateString() : 'N/A'}
                </div>
              </div>
            </div>

            <div className="detail-row">
              <div className="detail-item">
                <div className="detail-label">Resale cap (mint rule)</div>
                <div className="detail-value">{formatMaxResalesAllowed(listing.maxResales)}</div>
              </div>
              <div className="detail-item">
                <div className="detail-label">Resales used</div>
                <div className="detail-value">
                  {listing.resaleCount != null ? String(listing.resaleCount) : '—'}
                </div>
              </div>
            </div>
            <div className="detail-row">
              <div className="detail-item">
                <div className="detail-label">Organizer listing price cap</div>
                <div className="detail-value">
                  {formatEffectiveListingPriceCap(listing.organizerMaxListingEth)}
                </div>
              </div>
            </div>
          </div>

          {!isOwnListing && ms?.buyerHint && (
            <p className="listing-buyer-hint" role="status">
              {ms.buyerHint}
            </p>
          )}
          {isOwnListing && ms?.sellerHint && (
            <p className="listing-seller-hint" role="note">
              {ms.sellerHint}
            </p>
          )}
        </div>

        <div className="listing-actions">
          {isOwnListing ? (
            <button
              className="btn btn-warning"
              onClick={() => handleCancelListing(listing.tokenId)}
              disabled={loading && activeListingAction === listing.tokenId}
            >
              <span className="btn-icon"><Trash2 size={14} strokeWidth={1.8} aria-hidden="true" /></span>
              Cancel Listing
            </button>
          ) : (
            <button
              className="btn btn-primary"
              onClick={() => handleBuyTicket(listing)}
              disabled={
                (loading && activeListingAction === listing.tokenId) ||
                (user && !canPurchase)
              }
              title={user && !canPurchase && ms?.buyerHint ? ms.buyerHint : undefined}
            >
              {loading && activeListingAction === listing.tokenId ? (
                <>
                  <span className="loading-spinner" />
                  Processing...
                </>
              ) : !user ? (
                <>
                  <span className="btn-icon"><Zap size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                  Connect to Buy
                </>
              ) : !canPurchase ? (
                <>
                  <span className="btn-icon"><ShoppingBag size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                  {pastMemoriesMode ? 'Collect unavailable' : 'Purchase unavailable'}
                </>
              ) : (
                <>
                  <span className="btn-icon"><ShoppingBag size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                  {pastMemoriesMode ? `Collect for ${formatPrice(listing.price)} ETH` : `Buy for ${formatPrice(listing.price)} ETH`}
                </>
              )}
            </button>
          )}

          <button
            className="btn btn-outline"
            onClick={async () => {
              const isSeller =
                user?.wallet &&
                listing.seller &&
                String(listing.seller).toLowerCase() === String(user.wallet).toLowerCase();
              if (isSeller) {
                navigate(`/tickets?tokenId=${listing.tokenId}`);
                return;
              }
              let eid = listing.eventId;
              if (eid == null) {
                try {
                  eid = await blockchainService.getEventId(listing.tokenId);
                } catch {
                  eid = null;
                }
              }
              if (eid != null) {
                navigate(`/marketplace/event/${eid}?listingToken=${listing.tokenId}`);
              } else {
                navigate('/marketplace/browse');
              }
            }}
          >
            <span className="btn-icon"><Eye size={14} strokeWidth={1.8} aria-hidden="true" /></span>
            View Details
          </button>
        </div>
      </div>
    );
  };

  const renderListingsByType = (items) => {
    const official = items.filter((i) => i.listingType === 'official');
    const resale = items.filter((i) => i.listingType === 'resale');
    return (
      <>
        {official.length > 0 && (
          <div style={{ marginBottom: '1.1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <h4 style={{ margin: 0, color: 'var(--text-primary)' }}>Primary Listings (Official)</h4>
              <span className="badge primary">{official.length}</span>
            </div>
            <div className="listings-grid">
              {official.map((listing) => renderListingCard(listing))}
            </div>
          </div>
        )}
        {resale.length > 0 && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <h4 style={{ margin: 0, color: 'var(--text-primary)' }}>Resale Listings (Community)</h4>
              <span className="badge primary">{resale.length}</span>
            </div>
            <div className="listings-grid">
              {resale.map((listing) => renderListingCard(listing))}
            </div>
          </div>
        )}
      </>
    );
  };

  const handleEventCardSelect = (item) => {
    const entry = Object.entries(groupedListings).find(
      ([k, g]) => String(g.eventId) === String(item.eventId) || k === item.id
    );
    if (!entry) return;
    const [key, group] = entry;
    if (myListingsOnly && group.eventId != null) {
      navigate(`/marketplace/my-listings/event/${group.eventId}`);
      return;
    }
    if (forcedListingType && group.eventId != null) {
      navigate(`/marketplace/browse/${forcedListingType}/event/${group.eventId}`);
      return;
    }
    if (pastMemoriesMode && group.eventId != null) {
      navigate(`/marketplace/browse/memories/event/${group.eventId}`);
      return;
    }
    setSelectedEventKey(key);
  };

  if (loading && listings.length === 0) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner"></div>
          <p>Loading marketplace...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div 
      className="browse-listings-page ticket-ui"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      {!isMarketplaceRoute && (
        <div className="page-header">
          <div>
            <h2>
              {myListingsOnly
                ? 'Your listings'
                : pastMemoriesMode
                  ? lockedEventId
                    ? `Past event memory tickets${lockedEventTitle ? `: ${lockedEventTitle}` : ''}`
                    : 'Past event memory tickets'
                  : lockedEventId
                    ? `Buy tickets${lockedEventTitle ? `: ${lockedEventTitle}` : ''}`
                    : 'Browse tickets'}
            </h2>
            <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <div className="balance-display">
                <div className="status-dot connected" />
                Wallet: {formatAddress(user?.wallet)}
              </div>
              {realBalance && (
                <div className="balance-display">
                  <span className="balance-icon">
                    <Wallet size={16} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  Balance: {realBalance} ETH
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {lockedEventId && (
        <div
          className="card mp-locked-event-bar"
          style={{ marginBottom: 12, padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}
        >
          <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>Event filter active</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => navigate(myListingsOnly ? '/marketplace/my-listings' : '/marketplace/browse')}
          >
            Clear event filter
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => navigate(`/marketplace/event/${lockedEventId}`)}
          >
            Event details
          </button>
        </div>
      )}

      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}
      {!myListingsOnly && (
        <nav className="mp-mode-tabs" aria-label="Marketplace discovery modes">
          <NavLink to="/marketplace/browse/official" className={({ isActive }) => (isActive ? 'active' : '')}>
            Official primary
          </NavLink>
          <NavLink to="/marketplace/browse/resale" className={({ isActive }) => (isActive ? 'active' : '')}>
            Community resale
          </NavLink>
          <NavLink to="/marketplace/browse/memories" className={({ isActive }) => (isActive ? 'active' : '')}>
            Past memories
          </NavLink>
        </nav>
      )}
      {pastMemoriesMode && (
        <div className="card mp-collector-notice" style={{ marginBottom: 12 }}>
          <p className="mp-collector-notice__text">
            Collector notice: Past-event tickets are memory/treasure collectibles only and cannot be used for venue entry.
          </p>
        </div>
      )}

      {myListingsOnly && myResaleInsights && (
        <MarketplaceInsightsPanel
          title="My Listings Snapshot"
          subtitle="Your current listing position in marketplace"
          badgeText="Live wallet snapshot"
          primary={{
            label: 'Total listed value',
            value: `${myResaleInsights.totalValue} ETH`,
            sub: (
              <>
                Highest single listing&nbsp;<strong>{myResaleInsights.highest} ETH</strong>
              </>
            ),
            pill: (
              <>
                <Wallet size={14} strokeWidth={1.8} style={{ marginRight: 4 }} aria-hidden="true" />
                Resale wallet performance
              </>
            ),
            footLeft: (
              <>
                Active across <strong>{myResaleInsights.eventsCount}</strong> event
                {myResaleInsights.eventsCount === 1 ? '' : 's'}
              </>
            ),
            footRight: (
              <>
                <RefreshCw size={12} strokeWidth={1.8} style={{ marginRight: 4 }} aria-hidden="true" />
                {myResaleInsights.recentListings} new listing
                {myResaleInsights.recentListings === 1 ? '' : 's'} (7d)
              </>
            ),
          }}
          miniCards={[
            {
              icon: <Zap size={13} strokeWidth={1.8} aria-hidden="true" />,
              label: 'Peak ticket',
              value: `${myResaleInsights.highest} ETH`,
              meta: 'Highest current listing price across your resale inventory.',
            },
            {
              icon: <Store size={13} strokeWidth={1.8} aria-hidden="true" />,
              label: 'Listings footprint',
              value: `${myResaleInsights.eventsCount} events · ${myResaleInsights.recentListings} new (7d)`,
              meta:
                myResaleInsights.topEventName && myResaleInsights.topEventCount > 0
                  ? `Most active: ${myResaleInsights.topEventName} (${myResaleInsights.topEventCount} listing${
                      myResaleInsights.topEventCount === 1 ? '' : 's'
                    }).`
                  : 'Event spread and recency — details stay in the summary row below.',
            },
          ]}
          footerLeft={
            <>
              Top event by activity:&nbsp;
              <strong>{myResaleInsights.topEventName || 'No active resale events yet'}</strong>
              {myResaleInsights.topEventCount > 0 && (
                <>
                  {' '}
                  ({myResaleInsights.topEventCount} listing{myResaleInsights.topEventCount === 1 ? '' : 's'})
                </>
              )}
            </>
          }
          footerRight={
            <>
              <span className="resale-insights-footer-chip-dot" />
              Resale insights refresh automatically as your listings change.
            </>
          }
        />
      )}
      <MarketplacePulseStrip items={pulseSignals} ariaLabel="Browse marketplace pulse" />

      

      {!isResaleChooserPage && !isEventResultPage && (
        <MarketplaceBrowseToolbar
          search={search}
          onSearchChange={(v) => setSearch(sanitizeText(v, { maxLength: 80 }))}
          searchPlaceholder="Search events, ticket ref, or seller…"
          sortBy={sortBy}
          onSortChange={setSortBy}
          discoveryMode={discoveryMode}
          showListingType={!forcedListingType && !pastMemoriesMode}
          listingType={filters.listingType}
          onListingTypeChange={(v) =>
            setFilters((prev) => ({
              ...prev,
              listingType: v,
            }))
          }
          listingTypeDisabled={Boolean(forcedListingType)}
          filters={filters}
          onFiltersChange={setFilters}
          defaultFilters={defaultFilters}
          advancedActiveCount={advancedFilterBadgeCount}
          onResetAll={handleResetBrowseAll}
          onResetAdvanced={handleResetBrowseAdvanced}
          sortResetDefault={discoveryMode === 'public' ? 'recommended' : 'newest'}
          insightsSlot={
            !myListingsOnly ? (
              <ResaleBenchmarkCard
                benchmarkScope={benchmarkScopeEffective}
                onScopeChange={() => {}}
                showScopeSelect={false}
                disableScopeSelect
                benchmarkTotal={benchmarkTotal}
                benchmarkAvgPrice={benchmarkAvgPrice}
                benchmarkHighPremiumRate={benchmarkHighPremiumRate}
                maxForBar={maxForBar}
                discoveryStats={discoveryStats}
                onShareView={() => navigate('/marketplace/browse')}
                onCopySnapshot={handleCopyResaleSnapshot}
              />
            ) : null
          }
        />
      )}

      {/* Listings Grid */}
      {!isResaleChooserPage && (
      <div className="listings-section">
        {/* <div className="section-header">
          <h3>
            {pastMemoriesMode && !lockedEventId
              ? 'Past events archive'
              : myListingsOnly || !lockedEventId
                ? 'Events with Listings'
                : 'Available Tickets'}
            <span className="badge primary">
              {pastMemoriesMode && !lockedEventId
                ? pastEventsCatalog.length
                : myListingsOnly || !lockedEventId
                  ? groupedEntries.length
                  : filteredListings.length}
            </span>
          </h3>
          <div className="section-actions">
            <button 
              className="btn btn-outline"
              onClick={fetchListings}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="loading-spinner" />
                  Refreshing...
                </>
              ) : (
                <>
                  <span className="btn-icon"><RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                  Refresh
                </>
              )}
            </button>
          </div>
        </div> */}

        {showListingManageToolbar && (
          <div
            className="card"
            style={{
              marginBottom: 14,
              padding: '10px 14px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 10,
              alignItems: 'center',
            }}
          >
            <strong style={{ fontSize: '0.85rem' }}>
              Listing tools · {listingManageSelection.size} selected
            </strong>
            <span className="badge primary" style={{ fontSize: '0.72rem' }}>
              {myManageableListings.length} yours in view
            </span>
            <button
              type="button"
              className="btn btn-warning btn-sm"
              disabled={loading || listingManageSelection.size === 0}
              onClick={handleBatchDelistMine}
            >
              Delist selected
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={loading || listingManageSelection.size === 0}
              onClick={openPriceModalForSelection}
            >
              Update selected prices
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={loading}
              onClick={() => {
                setListingManageSelection(new Set(myManageableListings.map((l) => l.tokenId)));
              }}
            >
              Select all mine (view)
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={loading}
              onClick={() => setListingManageSelection(new Set())}
            >
              Clear selection
            </button>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Delist: ≤{MARKETPLACE_MAX_CANCEL_BATCH} per tx. Batch price updates: ≥{MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH}{' '}
              listings (gas preview), then ≤{MARKETPLACE_MAX_PRICE_UPDATE_BATCH} per tx.
            </span>
          </div>
        )}

        {pastMemoriesMode && !lockedEventId ? (
          pastEventsCatalog.length === 0 ? (
            <div className="empty-state card ticket-empty-state">
              <div className="empty-icon"><Store size={34} strokeWidth={1.8} aria-hidden="true" /></div>
              <p className="empty-title">No past events found</p>
              <p className="empty-description">Past events will appear here as memory collections.</p>
            </div>
          ) : (
            <DiscoveryEventRail
              heading="Past-event memories"
              subheading="Collectible timelines and completed drops — open the rail to revisit a show."
              items={pastEventsCatalog.map((event) =>
                buildExpandingEventCardItem(event, {
                  metricsContext: 'memories',
                  memoriesMode: true,
                  now: new Date(),
                })
              )}
              defaultButtonLabel="Open memories"
              onSelect={(item) => navigate(`/marketplace/browse/memories/event/${item.eventId}`)}
              renderActions={(item) => (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => navigate(`/marketplace/event/${item.eventId}`)}
                  >
                    Event details
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => navigate(`/marketplace/browse/memories/event/${item.eventId}`)}
                  >
                    Open memory tickets
                  </button>
                </div>
              )}
            />
          )
        ) : filteredListings.length === 0 ? (
          <div className="empty-state card ticket-empty-state">
            <div className="empty-icon">
              {search || advancedFilterBadgeCount > 0 ? (
                <Search size={34} strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Store size={34} strokeWidth={1.8} aria-hidden="true" />
              )}
            </div>
            <p className="empty-title">
              {search || advancedFilterBadgeCount > 0
                ? 'Nothing matches yet'
                : 'No tickets here right now'}
            </p>
            <p className="empty-description">
              {search || advancedFilterBadgeCount > 0
                ? 'Try a wider search, reset optional filters, or switch inventory type.'
                : 'New listings appear as organizers and fans publish them. You can list your own tickets anytime.'}
            </p>
            <div className="empty-actions">
              {(search || advancedFilterBadgeCount > 0) && (
                <button type="button" className="btn btn-secondary" onClick={handleResetBrowseAll}>
                  Reset search & filters
                </button>
              )}
              {user && (
                <button 
                  className="btn btn-primary"
                  onClick={() => navigate('/marketplace/sell')}
                >
                  List Your Tickets
                </button>
              )}
            </div>
          </div>
        ) : (myListingsOnly && !isMyListingsEventPage) || !lockedEventId ? (
          <div>
            <DiscoveryEventRail
              heading={myListingsOnly ? 'Your listings by event' : 'Events with resale inventory'}
              subheading={
                myListingsOnly
                  ? 'Manage or cancel listings per show — fewer, larger cards for faster scanning.'
                  : 'Resale pulse by experience — pick a card to drill into verified listings.'
              }
              items={groupedEntries.map(([key, group]) => {
                const sample = group.items[0] || {};
                const ms = sample.marketStatus;
                const lowestListingPriceEth = group.items.reduce((min, it) => {
                  const p = Number(it.price);
                  if (!Number.isFinite(p)) return min;
                  if (min == null || p < min) return p;
                  return min;
                }, null);
                const synthetic = {
                  eventId: group.eventId,
                  name: group.eventName,
                  venue: group.eventVenue || sample.eventVenue,
                  date: group.eventDate || sample.eventDate,
                  maxTickets: group.maxTickets ?? sample.maxTickets,
                  coverImageUrl: group.coverImageUrl || sample.coverImageUrl || '',
                  category: group.category || sample.category || '',
                  visualMood: group.visualMood || sample.visualMood || '',
                  isActive:
                    ms?.code === 'event_cancelled' || ms?.code === 'event_ended'
                      ? false
                      : true,
                  lifecycle:
                    ms?.code === 'event_cancelled' ? { key: 'cancelled' } : undefined,
                };
                return buildExpandingEventCardItem(synthetic, {
                  metricsContext: 'marketplaceListings',
                  listedCount: group.items.length,
                  lowestListingPriceEth,
                  now: new Date(),
                });
              })}
              defaultButtonLabel={myListingsOnly ? 'Manage listings' : pastMemoriesMode ? 'Open memories' : 'View listings'}
              onSelect={handleEventCardSelect}
              renderActions={(item) => (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => navigate(`/marketplace/event/${item.eventId}`)}
                  >
                    Event details
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleEventCardSelect(item)}
                  >
                    {myListingsOnly ? 'Cancel listing' : pastMemoriesMode ? 'Open memory tickets' : 'Buy ticket'}
                  </button>
                </div>
              )}
            />

            {!myListingsOnly && selectedGroup && (
              <div className="resale-discovery-panel card" style={{ marginBottom: '1.2rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <h4 style={{ margin: 0, color: 'var(--text-primary)' }}>{selectedGroup.eventName}</h4>
                  <span className="badge primary">{selectedGroup.items.length} listed</span>
                </div>
                <p style={{ margin: '0 0 12px', color: 'var(--text-tertiary)', fontSize: '0.85rem' }}>
                  {selectedGroup.eventDate ? new Date(selectedGroup.eventDate).toLocaleString() : 'Date TBC'}
                  {selectedGroup.eventVenue ? ` · ${selectedGroup.eventVenue}` : ''}
                  {selectedGroup.eventId ? ` · Event #${selectedGroup.eventId}` : ''}
                </p>
                {renderListingsByType(selectedGroup.items)}
              </div>
            )}
            {!myListingsOnly && !selectedGroup && groupedEntries.length > 0 && (
              <div className="resale-discovery-panel card" style={{ padding: '1rem', color: 'var(--text-secondary)' }}>
                Pick an event card above to view that event's listings.
              </div>
            )}
          </div>
        ) : (
          renderListingsByType(filteredListings)
        )}
      </div>
      )}

      <ListingBatchPriceModal
        open={priceModalOpen}
        onClose={() => !priceModalBusy && setPriceModalOpen(false)}
        busy={priceModalBusy}
        maxBatch={MARKETPLACE_MAX_PRICE_UPDATE_BATCH}
        batchUpdatesAvailable={priceBatchSupported}
        rows={[...listingManageSelection].map((tid) => {
          const l =
            filteredListings.find((x) => String(x.tokenId) === String(tid)) ||
            listings.find((x) => String(x.tokenId) === String(tid));
          return { tokenId: tid, currentPrice: l ? formatPrice(l.price) : '—' };
        })}
        onPrepareBatch={handlePriceModalPrepareBatch}
        onApplySequential={handlePriceModalSequential}
      />

      <MarketplaceBatchGasConfirmModal
        open={priceBatchGasOpen && Boolean(priceBatchGasData?.preview)}
        preview={priceBatchGasData?.preview}
        variant="priceUpdate"
        onClose={closePriceBatchGasModal}
        onConfirm={handlePriceBatchGasConfirmExecute}
      />

      {location.pathname.startsWith('/marketplace/browse') && !loading ? (
        <MarketplaceDiscoveryContinuity
          title="Keep the marketplace in motion"
          subtitle="Trending listings update on-chain — hop to the feed, events grid, or hub when you are done here."
        />
      ) : null}

      {/* <details className="mp-tips-disclosure card">
        <summary>How buying on BlockPass works</summary>
        <div className="tips-grid">
          <div className="tip-item">
            <div className="tip-icon"><CheckCircle2 size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Verified Listings</strong>
              <p>All listings are verified on-chain for authenticity</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><ShieldCheck size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Secure Transactions</strong>
              <p>Smart contracts ensure safe ticket transfers</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><Wallet size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Royalty Protection</strong>
              <p>Original organizers earn royalties on resales</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><Zap size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Instant Delivery</strong>
              <p>Tickets transfer immediately after purchase</p>
            </div>
          </div>
        </div>
      </details> */}
    </motion.div>
  );
};

export default BrowseListings;