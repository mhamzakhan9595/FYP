import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useMarketplaceChrome } from '../hooks/useMarketplaceChrome.js';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, ticketsAPI } from '../services/api.js';
import blockchainService, {
  MARKETPLACE_MAX_LIST_BATCH,
  LEGACY_BULK_LIST_MAX_TICKETS,
  MARKETPLACE_MAX_PRICE_UPDATE_BATCH,
  MARKETPLACE_MAX_CANCEL_BATCH,
  MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH,
} from '../services/blockchain.js';
import ListingBatchPriceModal from './ListingBatchPriceModal.jsx';
import MarketplaceBatchGasConfirmModal from './ui/MarketplaceBatchGasConfirmModal.jsx';
import { sanitizeDecimalInput, isValidEthLikePrice } from '../utils/formValidation.js';
import {
  getOrderedListableTokenIds,
  selectFirstNTokens,
  expandSelectionByCount,
  getPrefixSelectionLength,
  parseQuantityInput,
  previewBatchTxCount,
} from '../utils/bulkTicketSelection.js';
import {
  Wallet,
  ShoppingBag,
  XCircle,
  X,
  CheckCircle2,
  Ticket,
  RefreshCw,
  List,
  TrendingUp,
  Trash2,
  Clock3,
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  SlidersHorizontal,
} from 'lucide-react';
import '../EventManagement.css';
import "../AvailableEvents.css";
import "../Common.css";
import "../TicketDesignSystem.css";
import "../ResaleDiscovery.css";
import './marketplace/MarketplaceBrowseToolbar.css';
import ExpandingEventCards from './ui/ExpandingEventCards';
import { buildExpandingEventCardItem } from '../utils/eventCardPresentation.js';
import ResalePathCard from './ui/ResalePathCard';
import MarketplaceInsightsPanel from './ui/MarketplaceInsightsPanel';
import {
  formatEffectiveListingPriceCap,
  formatMaxResalesAllowed,
  ticketLifecycleBlocksSecondaryMarketActions,
} from '../utils/marketplaceDisplay.js';
import { txBannerMessage, readableError, formatTxSnippet } from '../utils/feedback.js';

const SellTickets = ({
  mode = 'all', // all | chooser | upcoming | past | event
} = {}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const sellBackFromNav =
    typeof location.state?.sellBack === 'string' && location.state.sellBack.startsWith('/marketplace/')
      ? location.state.sellBack
      : null;
  const { eventId: routeEventId } = useParams();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selling, setSelling] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [realBalance, setRealBalance] = useState('');
  const [filter, setFilter] = useState('all'); // kept for scoped filtering logic
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [priceInputs, setPriceInputs] = useState({});
  const [priceErrors, setPriceErrors] = useState({});
  const [activeTokenAction, setActiveTokenAction] = useState(null);
  const [bulkSelectedTokenIds, setBulkSelectedTokenIds] = useState([]);
  const [bulkPriceInput, setBulkPriceInput] = useState('');
  const [bulkPriceError, setBulkPriceError] = useState('');
  const [bulkListingProgress, setBulkListingProgress] = useState(null);
  const [bulkListConfirmOpen, setBulkListConfirmOpen] = useState(false);
  const [bulkListConfirmData, setBulkListConfirmData] = useState(null);
  const [bulkListConfirmLoading, setBulkListConfirmLoading] = useState(false);
  const [pendingWithdrawEth, setPendingWithdrawEth] = useState('0');
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [bulkQtyInput, setBulkQtyInput] = useState('');
  const [listedBulkSelectedIds, setListedBulkSelectedIds] = useState([]);
  const [listedPriceModalOpen, setListedPriceModalOpen] = useState(false);
  const [listedPriceModalBusy, setListedPriceModalBusy] = useState(false);
  const [listedPriceBatchSupported, setListedPriceBatchSupported] = useState(true);
  const [listedPriceBatchGasOpen, setListedPriceBatchGasOpen] = useState(false);
  const [listedPriceBatchGasData, setListedPriceBatchGasData] = useState(null);
  const [eventNameMap, setEventNameMap] = useState({});
  const [eventDetailsMap, setEventDetailsMap] = useState({});
  const [selectedEventKey, setSelectedEventKey] = useState('');
  const [sellTimelineSegment, setSellTimelineSegment] = useState('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const closeBtnRef = useRef(null);
  const openBtnRef = useRef(null);
  const isEventMode = mode === 'event' && Boolean(routeEventId);
  const isChooserMode = mode === 'chooser';
  const isUnifiedHub = mode === 'all';
  const isMarketplaceRoute = location.pathname.startsWith('/marketplace');
  const { mergeChrome } = useMarketplaceChrome();

  const sellChrome = useMemo(() => {
    let title = '';
    let subtitle = null;
    let backFallback = '/marketplace';

    if (isChooserMode) {
      subtitle = 'Choose timeline to open event inventory';
    } else if (isEventMode) {
      title = `Sell tickets · ${eventNameMap[String(routeEventId)] || `Event #${routeEventId}`}`;
      subtitle = 'List and manage resale for this event';
      backFallback = sellBackFromNav || '/marketplace/sell';
    } else if (mode === 'all') {
      subtitle = null;
    } else if (mode === 'upcoming') {
      title = 'Sell tickets · Upcoming';
      subtitle = 'Active and upcoming events';
      backFallback = '/marketplace/sell';
    } else if (mode === 'past') {
      title = 'Sell tickets · Past';
      subtitle = 'Archive event inventory';
      backFallback = '/marketplace/sell';
    }

    return { title, subtitle, backFallback, showBack: Boolean(isEventMode) };
  }, [isChooserMode, isEventMode, isUnifiedHub, mode, routeEventId, eventNameMap, sellBackFromNav]);

  useEffect(() => {
    setSellTimelineSegment('all');
  }, [mode, routeEventId]);

  useEffect(() => {
    if (!filtersOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFiltersOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [filtersOpen]);

  useEffect(() => {
    if (filtersOpen) {
      const t = window.setTimeout(() => closeBtnRef.current?.focus(), 50);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [filtersOpen]);

  const closeFiltersDrawer = () => {
    setFiltersOpen(false);
    window.setTimeout(() => openBtnRef.current?.focus(), 0);
  };

  useEffect(() => {
    if (!isMarketplaceRoute) return;
    mergeChrome(sellChrome);
  }, [isMarketplaceRoute, sellChrome, mergeChrome]);

  const refreshMarketplacePending = useCallback(async () => {
    if (!user?.wallet) return;
    try {
      const p = await blockchainService.getMarketplacePendingWithdrawalEth();
      setPendingWithdrawEth(p);
    } catch {
      setPendingWithdrawEth('0');
    }
  }, [user?.wallet]);

  useEffect(() => {
    if (user?.wallet) {
      fetchTickets();
      checkBalance();
    } else {
      navigate('/connect');
    }
  }, [user?.wallet]);

  useEffect(() => {
    if (user?.wallet && isMarketplaceRoute) refreshMarketplacePending();
  }, [user?.wallet, isMarketplaceRoute, tickets.length, refreshMarketplacePending]);

  const checkBalance = async () => {
    if (isMarketplaceRoute) return;
    try {
      const balance = await blockchainService.getRealBalance();
      setRealBalance(balance);
    } catch (error) {
      console.error('Error checking balance:', error);
    }
  };

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const [ticketsResponse, eventsResponse] = await Promise.all([
        ticketsAPI.getOwnedTickets(user.wallet),
        eventsAPI.getEvents(),
      ]);
      const userTickets = ticketsResponse.tickets || [];
      const eventMap = {};
      const eventDetails = {};
      (eventsResponse.events || []).forEach((event) => {
        eventMap[String(event.eventId)] = event.name;
        eventDetails[String(event.eventId)] = event;
      });
      setEventNameMap(eventMap);
      setEventDetailsMap(eventDetails);
      
      // Check which tickets are already listed
      const ticketsWithListingStatus = await Promise.all(
        userTickets.map(async (ticket) => {
          try {
            const isListed = await blockchainService.isListed(ticket.tokenId);
            const listing = isListed ? await blockchainService.getListing(ticket.tokenId) : null;
            const maxResalePrice = await blockchainService.getEffectiveMaxResalePrice(ticket.tokenId);
            
            return {
              ...ticket,
              isListed,
              currentListing: listing,
              maxResalePrice
            };
          } catch (error) {
            console.error(`Error checking listing for ticket ${ticket.tokenId}:`, error);
            return {
              ...ticket,
              isListed: false,
              currentListing: null,
              maxResalePrice: '0'
            };
          }
        })
      );
      
      setTickets(ticketsWithListingStatus);
      
      // Initialize price inputs
      const initialPrices = {};
      ticketsWithListingStatus.forEach(ticket => {
        if (ticket.currentListing?.price) {
          initialPrices[ticket.tokenId] = ticket.currentListing.price;
        } else {
          initialPrices[ticket.tokenId] = '';
        }
      });
      setPriceInputs(initialPrices);

      if (isMarketplaceRoute) {
        try {
          const p = await blockchainService.getMarketplacePendingWithdrawalEth();
          setPendingWithdrawEth(p);
        } catch { /* ignore */ }
      }
    } catch (error) {
      console.error('Error fetching tickets:', error);
      setError('Failed to load your tickets. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleWithdrawMarketplace = async () => {
    try {
      setWithdrawBusy(true);
      setError('');
      setSuccess('');
      const r = await blockchainService.withdrawMarketplaceProceeds();
      if (r.success) {
        setSuccess(txBannerMessage('Withdrawal submitted.', r.transactionHash));
        await refreshMarketplacePending();
      } else {
        setError(readableError(r.error, 'Withdrawal could not be completed.'));
      }
    } catch (e) {
      setError(readableError(e, 'Withdrawal could not be completed.'));
    } finally {
      setWithdrawBusy(false);
    }
  };

  const validateTicketReadyToList = async (ticket, price) => {
    if (ticket.isListed) {
      return { ok: false, error: 'Ticket already listed. Cancel the existing listing first.' };
    }
    if (ticket.isUsed) {
      return { ok: false, error: 'Ticket already used.' };
    }
    if (ticketLifecycleBlocksSecondaryMarketActions(ticket)) {
      return {
        ok: false,
        error: 'This ticket cannot be listed while it is in a refund or collectible-only lifecycle state.',
      };
    }
    const currentResaleCount = await blockchainService.getResaleCount(ticket.tokenId);
    const maxResales = await blockchainService.getMaxResales(ticket.tokenId);
    if (maxResales === 0) {
      return {
        ok: false,
        error:
          'Max resales on-chain is 0 (event was usually registered with maxResales = 0). The marketplace needs at least 1 sale slot to list. Mint new tickets after registering the event with max resales ≥ 1.',
      };
    }
    if (currentResaleCount >= maxResales) {
      return { ok: false, error: `Cannot list ticket. Maximum resales reached (${maxResales}).` };
    }
    const isValidPrice = await blockchainService.isPriceValid(ticket.tokenId, price);
    if (!isValidPrice) {
      return { ok: false, error: 'Invalid price. It exceeds maximum allowed resale price.' };
    }
    return { ok: true };
  };

  const handleListTicket = async (ticket, price) => {
    try {
      setSelling(true);
      setActiveTokenAction(ticket.tokenId);
      setError('');
      setSuccess('');

      const v = await validateTicketReadyToList(ticket, price);
      if (!v.ok) {
        setError(v.error);
        return;
      }

      const result = await blockchainService.listTicket(ticket.tokenId, price);

      if (result.success) {
        setSuccess(txBannerMessage('Ticket listed on the marketplace.', result.transactionHash));
        setTimeout(() => {
          fetchTickets();
          checkBalance();
        }, 3000);
      } else {
        setError(readableError(result.error, 'Listing could not be completed.'));
      }
    } catch (error) {
      console.error('Error listing ticket:', error);
      setError(readableError(error, 'Listing could not be completed.'));
    } finally {
      setSelling(false);
      setActiveTokenAction(null);
    }
  };

  const handleBulkPriceChange = (value) => {
    const sanitized = sanitizeDecimalInput(value, 6);
    const errorText =
      sanitized && !isValidEthLikePrice(sanitized)
        ? 'Enter a valid positive ETH amount (max 6 decimals).'
        : '';
    setBulkPriceError(errorText);
    setBulkPriceInput(sanitized);
  };

  const handleCancelListing = async (ticket) => {
    try {
      setSelling(true);
      setActiveTokenAction(ticket.tokenId);
      setError('');
      
      const result = await blockchainService.cancelListing(ticket.tokenId);
      
      if (result.success) {
        setSuccess(txBannerMessage('Listing cancelled.', result.transactionHash));
        setTimeout(() => fetchTickets(), 3000);
      } else {
        setError(readableError(result.error, 'Could not cancel the listing.'));
      }
    } catch (error) {
      console.error('Cancel error:', error);
      setError(readableError(error, 'Could not cancel the listing.'));
    } finally {
      setSelling(false);
      setActiveTokenAction(null);
    }
  };

  const handleUpdatePrice = async (ticket, newPrice) => {
    if (ticketLifecycleBlocksSecondaryMarketActions(ticket)) {
      setError('Price updates are not available for tickets in refund or collectible-only states. Cancel the listing if you need to clear escrow.');
      return;
    }
    try {
      setSelling(true);
      setActiveTokenAction(ticket.tokenId);
      setError('');

      const result = await blockchainService.smartUpdateListingPrice(ticket.tokenId, newPrice);

      if (result.success) {
        setSuccess(txBannerMessage('Listing price updated.', result.transactionHash));
        setTimeout(() => fetchTickets(), 2500);
      } else {
        setError(readableError(result.error, 'Price could not be updated.'));
      }
    } catch (error) {
      console.error('Update price error:', error);
      setError(readableError(error, 'Price could not be updated.'));
    } finally {
      setSelling(false);
      setActiveTokenAction(null);
    }
  };

  const openListedBulkPriceModal = async () => {
    if (listedBulkSelectedIds.length === 0) {
      setError('Select listed tickets first.');
      return;
    }
    setError('');
    setListedPriceBatchSupported(await blockchainService.supportsMarketplacePriceUpdate());
    setListedPriceModalOpen(true);
  };

  const handleListedBulkDelist = async () => {
    if (listedBulkSelectedIds.length === 0) return;
    try {
      setSelling(true);
      setError('');
      setSuccess('');
      const r = await blockchainService.batchCancelListingsChunked(listedBulkSelectedIds, (cur, tot) => {
        setSuccess(`Delist batch ${cur}/${tot}…`);
      });
      if (!r.success) {
        setError(readableError(r.error, 'Batch delist could not be completed.'));
        return;
      }
      setSuccess(`Delisted in ${r.batchCount} on-chain step(s).`);
      setListedBulkSelectedIds([]);
      await fetchTickets();
    } catch (e) {
      setError(readableError(e, 'Batch delist could not be completed.'));
    } finally {
      setSelling(false);
    }
  };

  const closeListedPriceBatchGasModal = () => {
    setListedPriceBatchGasOpen(false);
    setListedPriceBatchGasData(null);
  };

  const handleListedPriceModalPrepareBatch = async (pairs) => {
    setListedPriceModalBusy(true);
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
      setListedPriceBatchGasData({ pairs, preview });
      setListedPriceModalOpen(false);
      setListedPriceBatchGasOpen(true);
    } catch (e) {
      setError(readableError(e, 'Could not prepare the batch price update.'));
    } finally {
      setListedPriceModalBusy(false);
    }
  };

  const handleListedPriceBatchGasConfirmExecute = async () => {
    if (!listedPriceBatchGasData?.pairs) return;
    const { pairs } = listedPriceBatchGasData;
    closeListedPriceBatchGasModal();
    setListedPriceModalBusy(true);
    setError('');
    setSuccess('');
    try {
      const ids = pairs.map((p) => p.tokenId);
      const prices = pairs.map((p) => p.price);
      const r = await blockchainService.updateListingsPricesBatchChunked(ids, prices, (cur, tot) => {
        setSuccess(`Price batch ${cur}/${tot}…`);
      });
      if (!r.success) {
        setError(readableError(r.error, 'Price update could not be completed.'));
        await fetchTickets();
        return;
      }
      setSuccess(`Updated prices in ${r.batchCount} transaction(s).`);
      setListedBulkSelectedIds([]);
      await fetchTickets();
    } finally {
      setListedPriceModalBusy(false);
    }
  };

  const handleListedPriceModalSequential = async (pairs) => {
    setListedPriceModalBusy(true);
    setError('');
    setSuccess('');
    try {
      const r = await blockchainService.updateListingPricesSequential(pairs, (i, tot, tid) => {
        setSuccess(`Price ${i}/${tot} (#${tid})…`);
      });
      await fetchTickets();
      if (r.failed.length > 0) {
        setError(
          `Updated ${r.succeeded.length}; failed ${r.failed.length}: ${r.failed
            .map((f) => `#${f.tokenId} ${f.error || ''}`)
            .join('; ')}`
        );
        return;
      }
      setSuccess(`Updated ${r.succeeded.length} listing(s).`);
      setListedPriceModalOpen(false);
      setListedBulkSelectedIds([]);
    } finally {
      setListedPriceModalBusy(false);
    }
  };

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const handlePriceChange = (tokenId, value) => {
    const sanitized = sanitizeDecimalInput(value, 6);
    const errorText = sanitized && !isValidEthLikePrice(sanitized)
      ? 'Enter a valid positive ETH amount (max 6 decimals).'
      : '';
    setPriceErrors((prev) => ({ ...prev, [tokenId]: errorText }));
    setPriceInputs({
      ...priceInputs,
      [tokenId]: sanitized
    });
  };

  const getSuggestedPrice = (ticket) => {
    // Simple price suggestion based on resale count
    const basePrice = 0.1; // Base price in ETH
    const cap = Number(ticket.maxResales) || 1;
    const resaleMultiplier = Math.max(1 - (Number(ticket.resaleCount || 0) / cap), 0.5);
    return (basePrice * resaleMultiplier).toFixed(4);
  };

  const getMaxResalePriceDisplay = (ticket) => {
    if (!ticket?.maxResalePrice || ticket.maxResalePrice === '0') return 'No price cap';
    return `${ticket.maxResalePrice} ETH max`;
  };

  /** Tickets in the current page scope; useCallback so derived lists stay referentially stable between renders. */
  const ticketMatchesDiscoveryScope = useCallback(
    (ticket) => {
      const now = new Date();
      if (isEventMode) return String(ticket.eventId) === String(routeEventId);
      if (mode === 'upcoming') {
        const ev = eventDetailsMap[String(ticket.eventId)];
        if (!ev?.date) return true;
        return new Date(ev.date) > now;
      }
      if (mode === 'past') {
        const ev = eventDetailsMap[String(ticket.eventId)];
        if (!ev?.date) return false;
        return new Date(ev.date) <= now;
      }
      if (mode === 'all') {
        if (sellTimelineSegment === 'all') return true;
        const ev = eventDetailsMap[String(ticket.eventId)];
        if (sellTimelineSegment === 'upcoming') {
          if (!ev?.date) return true;
          return new Date(ev.date) > now;
        }
        if (sellTimelineSegment === 'past') {
          if (!ev?.date) return false;
          return new Date(ev.date) <= now;
        }
      }
      return true;
    },
    [isEventMode, routeEventId, mode, sellTimelineSegment, eventDetailsMap]
  );

  const filteredTickets = useMemo(() => {
    if (filter === 'available') return tickets.filter((ticket) => !ticket.isUsed && !ticket.isListed);
    if (filter === 'listed') return tickets.filter((ticket) => ticket.isListed);
    if (filter === 'used') return tickets.filter((ticket) => ticket.isUsed);
    return tickets;
  }, [tickets, filter]);

  const scopedTickets = useMemo(
    () => tickets.filter(ticketMatchesDiscoveryScope),
    [tickets, ticketMatchesDiscoveryScope]
  );

  const timelineTickets = useMemo(
    () => filteredTickets.filter(ticketMatchesDiscoveryScope),
    [filteredTickets, ticketMatchesDiscoveryScope]
  );

  const now = new Date();

  const groupedTickets = useMemo(
    () =>
      timelineTickets.reduce((acc, ticket) => {
        const name = eventNameMap[String(ticket.eventId)] || ticket.eventName || `Event #${ticket.eventId}`;
        const key = `${ticket.eventId ?? 'unknown'}::${name}`;
        const details = eventDetailsMap[String(ticket.eventId)] || {};
        if (!acc[key]) {
          acc[key] = {
            eventId: ticket.eventId,
            eventName: name,
            eventVenue: details.venue || null,
            eventDate: details.date || null,
            items: [],
          };
        }
        acc[key].items.push(ticket);
        return acc;
      }, {}),
    [timelineTickets, eventNameMap, eventDetailsMap]
  );
  const groupedEntries = Object.entries(groupedTickets);
  const selectedGroup = groupedEntries.find(([key]) => key === selectedEventKey)?.[1] || null;

  const ticketsToShow = useMemo(() => {
    if (!isEventMode && !selectedGroup) return [];
    return isEventMode ? timelineTickets : selectedGroup.items;
  }, [isEventMode, selectedGroup, timelineTickets]);

  useEffect(() => {
    if (!groupedEntries.length) {
      setSelectedEventKey('');
      return;
    }
    if (selectedEventKey && !groupedTickets[selectedEventKey]) {
      setSelectedEventKey('');
    }
  }, [selectedEventKey, groupedEntries.length, filter]);

  const listedInView = useMemo(
    () => ticketsToShow.filter((t) => t.isListed && !t.isUsed),
    [ticketsToShow]
  );

  const listedBulkEligibleIds = useMemo(
    () =>
      new Set(
        listedInView
          .filter((t) => !ticketLifecycleBlocksSecondaryMarketActions(t))
          .map((t) => t.tokenId)
      ),
    [listedInView]
  );

  const listedBulkSet = useMemo(() => new Set(listedBulkSelectedIds), [listedBulkSelectedIds]);

  useEffect(() => {
    if (filter !== 'listed' && filter !== 'all') setListedBulkSelectedIds([]);
  }, [filter]);

  useEffect(() => {
    setListedBulkSelectedIds((prev) => {
      const next = prev.filter((id) => listedBulkEligibleIds.has(id));
      if (next.length === prev.length && next.every((id, i) => id === prev[i])) return prev;
      return next;
    });
  }, [listedBulkEligibleIds]);

  const toggleListedBulkToken = (tokenId) => {
    setListedBulkSelectedIds((prev) =>
      prev.includes(tokenId) ? prev.filter((id) => id !== tokenId) : [...prev, tokenId]
    );
  };

  const listableInView = useMemo(
    () =>
      ticketsToShow.filter(
        (t) => !t.isUsed && !t.isListed && !ticketLifecycleBlocksSecondaryMarketActions(t)
      ),
    [ticketsToShow]
  );

  const listableIdsKey = listableInView
    .map((t) => t.tokenId)
    .slice()
    .sort((a, b) => a - b)
    .join(',');

  useEffect(() => {
    const ids = listableIdsKey
      ? listableIdsKey.split(',').map((n) => parseInt(n, 10)).filter((n) => !Number.isNaN(n))
      : [];
    const allowed = new Set(ids);
    setBulkSelectedTokenIds((prev) => {
      const next = prev.filter((id) => allowed.has(id));
      if (next.length === prev.length && next.every((id, i) => id === prev[i])) return prev;
      return next;
    });
  }, [listableIdsKey]);

  const toggleBulkToken = (tokenId) => {
    setBulkSelectedTokenIds((prev) =>
      prev.includes(tokenId) ? prev.filter((id) => id !== tokenId) : [...prev, tokenId]
    );
  };

  const listableOrderedIds = useMemo(
    () => getOrderedListableTokenIds(listableInView),
    [listableInView]
  );

  const bulkSelectedSet = useMemo(() => new Set(bulkSelectedTokenIds), [bulkSelectedTokenIds]);

  const prefixSelectionLen = useMemo(
    () => getPrefixSelectionLength(listableOrderedIds, bulkSelectedTokenIds),
    [listableOrderedIds, bulkSelectedTokenIds]
  );

  const bulkBatchTxPreview = useMemo(
    () => previewBatchTxCount(MARKETPLACE_MAX_LIST_BATCH, bulkSelectedTokenIds.length),
    [bulkSelectedTokenIds.length]
  );

  const bulkEstimatedListingEth = useMemo(() => {
    if (!bulkPriceInput || bulkPriceError) return null;
    const p = parseFloat(String(bulkPriceInput).replace(/,/g, ''));
    if (!Number.isFinite(p) || p < 0) return null;
    if (bulkSelectedTokenIds.length === 0) return null;
    return p * bulkSelectedTokenIds.length;
  }, [bulkPriceInput, bulkPriceError, bulkSelectedTokenIds.length]);

  const applyFirstNCount = useCallback(
    (n) => {
      setBulkSelectedTokenIds(selectFirstNTokens(listableOrderedIds, n));
    },
    [listableOrderedIds]
  );

  const applyQtyFromInput = useCallback(() => {
    const n = parseQuantityInput(bulkQtyInput);
    if (n === null) return;
    applyFirstNCount(n);
  }, [bulkQtyInput, applyFirstNCount]);

  const expandBy = useCallback(
    (delta) => {
      setBulkSelectedTokenIds((prev) => expandSelectionByCount(listableOrderedIds, prev, delta));
    },
    [listableOrderedIds]
  );

  const selectAllListable = useCallback(() => {
    setBulkSelectedTokenIds([...listableOrderedIds]);
  }, [listableOrderedIds]);

  const clearBulkSelection = useCallback(() => {
    setBulkSelectedTokenIds([]);
  }, []);

  const formatBulkFailureSummary = (arr, heading = '') => {
    const detail = arr
      .slice(0, 5)
      .map((f) => `#${f.tokenId}: ${f.reason}`)
      .join('; ');
    const tail = arr.length > 5 ? `; …and ${arr.length - 5} more` : '';
    return heading ? `${heading} ${detail}${tail}` : `${detail}${tail}`;
  };

  const closeBulkListConfirmModal = () => {
    setBulkListConfirmOpen(false);
    setBulkListConfirmData(null);
  };

  const handleBulkListPrepare = async () => {
    const selectedTickets = bulkSelectedTokenIds
      .map((id) => listableInView.find((t) => t.tokenId === id))
      .filter(Boolean);

    if (selectedTickets.length === 0) {
      setError('Select at least one ticket to list.');
      return;
    }
    if (!bulkPriceInput || bulkPriceError) {
      setError('Enter a valid listing price for bulk listing.');
      return;
    }

    try {
      setBulkListConfirmLoading(true);
      setError('');
      setSuccess('');
      const failures = [];
      const validTickets = [];

      for (const ticket of selectedTickets) {
        const v = await validateTicketReadyToList(ticket, bulkPriceInput);
        if (!v.ok) failures.push({ tokenId: ticket.tokenId, reason: v.error });
        else validTickets.push(ticket);
      }

      if (validTickets.length === 0) {
        setError(formatBulkFailureSummary(failures));
        return;
      }

      const tokenIds = validTickets.map((t) => t.tokenId);
      const prices = validTickets.map(() => bulkPriceInput);
      const preview = await blockchainService.previewBulkListTicketsGas(tokenIds, prices);

      if (!preview.ok) {
        setError(readableError(preview.error, 'Could not estimate fees for this listing batch.'));
        return;
      }

      setBulkListConfirmData({
        preview,
        validTickets,
        failures,
        tokenIds,
        prices,
      });
      setBulkListConfirmOpen(true);
    } catch (err) {
      console.error('Bulk list prepare error:', err);
      setError(readableError(err, 'Could not prepare bulk listing.'));
    } finally {
      setBulkListConfirmLoading(false);
    }
  };

  const handleBulkListConfirmExecute = async () => {
    if (!bulkListConfirmData?.preview) return;
    const { preview, failures, tokenIds, prices, validTickets } = bulkListConfirmData;
    if (preview.mode === 'batch' && preview.exceedsBlockLimit) return;

    setBulkListConfirmOpen(false);
    setBulkListConfirmData(null);

    if (preview.mode === 'legacy' && validTickets.length > LEGACY_BULK_LIST_MAX_TICKETS) {
      setError(
        `Without batch listing on-chain, bulk legacy listing is limited to ${LEGACY_BULK_LIST_MAX_TICKETS} tickets. Redeploy Marketplace with listTicketsBatch or select fewer tickets.`
      );
      return;
    }

    try {
      setSelling(true);
      setError('');
      setSuccess('');

      let result;
      if (preview.mode === 'legacy') {
        setBulkListingProgress({ current: 0, total: validTickets.length, mode: 'legacy' });
        result = await blockchainService.listTicketsLegacySequential(
          tokenIds,
          prices,
          (cur, tot) => setBulkListingProgress({ current: cur, total: tot, mode: 'legacy' })
        );
      } else {
        const batchTotal = Math.ceil(validTickets.length / MARKETPLACE_MAX_LIST_BATCH);
        setBulkListingProgress({ current: 0, total: batchTotal, mode: 'batch' });
        result = await blockchainService.listTicketsBatchChunked(
          tokenIds,
          prices,
          (batchIdx, total) =>
            setBulkListingProgress({ current: batchIdx, total, mode: 'batch' })
        );
      }

      setBulkSelectedTokenIds([]);

      if (result.success) {
        const txNote =
          result.batchCount === 1 && result.transactionHashes?.[0]
            ? ` Reference: ${formatTxSnippet(result.transactionHashes[0])}.`
            : preview.mode === 'legacy'
              ? ` ${result.batchCount} wallet confirmation(s).`
              : ` ${result.batchCount} batch confirmation(s).`;
        setSuccess(`Listed ${validTickets.length} ticket(s).${txNote}`);
        if (failures.length > 0) {
          setError(formatBulkFailureSummary(failures, 'Skipped (validation):'));
        }
      } else {
        const listed = typeof result.listedSoFar === 'number' ? result.listedSoFar : 0;
        if (listed > 0) {
          setSuccess(`Partially listed: ${listed} ticket(s) confirmed before the error.`);
        }
        let errMsg = readableError(result.error, 'Listing could not be completed.');
        if (failures.length > 0) {
          errMsg += ` ${formatBulkFailureSummary(failures, 'Skipped (validation):')}`;
        }
        setError(errMsg);
      }

      await fetchTickets();
      checkBalance();
    } catch (err) {
      console.error('Bulk list error:', err);
      setError(readableError(err, 'Bulk listing was interrupted. Try again or list tickets one at a time.'));
    } finally {
      setSelling(false);
      setActiveTokenAction(null);
      setBulkListingProgress(null);
    }
  };

  const stats = {
    total: tickets.length,
    available: tickets.filter(t => !t.isUsed && !t.isListed).length,
    listed: tickets.filter(t => t.isListed).length,
    used: tickets.filter(t => t.isUsed).length
  };

  const discoveryStats = {
    available: scopedTickets.filter((t) => !t.isUsed && !t.isListed).length,
    listed: scopedTickets.filter((t) => t.isListed).length,
    used: scopedTickets.filter((t) => t.isUsed).length,
    total: scopedTickets.length,
  };

  const timelineStats = {
    upcoming: tickets.filter((ticket) => {
      const ev = eventDetailsMap[String(ticket.eventId)];
      if (!ev?.date) return true;
      return new Date(ev.date) > now;
    }).length,
    past: tickets.filter((ticket) => {
      const ev = eventDetailsMap[String(ticket.eventId)];
      if (!ev?.date) return false;
      return new Date(ev.date) <= now;
    }).length,
  };

  const discoveryPanelCopy =
    isChooserMode
      ? {
          titleNote: 'All owned tickets',
          description: 'Selling inventory insights grouped by event timeline.',
          thirdLabel: 'Upcoming / Ongoing',
          thirdHint: 'Tickets tied to upcoming events',
          thirdValue: timelineStats.upcoming,
        }
      : isUnifiedHub
        ? {
            titleNote: 'Unified sell hub',
            description: 'All resale inventory in one place — narrow by timeline, then open an event.',
            thirdLabel: 'Past tickets',
            thirdHint: 'Completed-event inventory',
            thirdValue: timelineStats.past,
          }
        : isEventMode
          ? {
              titleNote: `Event #${routeEventId}`,
              description: 'Counts for this event only.',
              thirdLabel: 'Used',
              thirdHint: 'Tickets already redeemed or scanned',
              thirdValue: discoveryStats.used,
            }
          : mode === 'upcoming'
            ? {
                titleNote: 'Ongoing & upcoming events only',
                description: 'Inventory for events that have not started yet.',
                thirdLabel: 'Used',
                thirdHint: 'Among tickets for upcoming events',
                thirdValue: discoveryStats.used,
              }
            : {
                titleNote: 'Past events only',
                description: 'Inventory for events that have already occurred.',
                thirdLabel: 'Used',
                thirdHint: 'Among tickets for past events',
                thirdValue: discoveryStats.used,
              };

  const sellFiltersActiveCount = filter !== 'all' ? 1 : 0;
  const sellFilterDrawer = filtersOpen
    ? createPortal(
        <>
          <div
            className="mp-browse-drawer-overlay mp-browse-drawer-overlay--open"
            role="presentation"
            aria-hidden={!filtersOpen}
            onClick={closeFiltersDrawer}
          />
          <div
            className="mp-browse-drawer mp-browse-drawer--open"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sell-filters-title"
          >
            <div className="mp-browse-drawer__head">
              <div>
                <h2 id="sell-filters-title">Refine sell inventory</h2>
                <p>Optional filters for ticket state in your current timeline scope.</p>
              </div>
              <button
                type="button"
                ref={closeBtnRef}
                className="mp-browse-drawer__close"
                aria-label="Close filters"
                onClick={closeFiltersDrawer}
              >
                <X size={20} strokeWidth={1.8} aria-hidden />
              </button>
            </div>
            <div className="mp-browse-drawer__body">
              <section className="mp-browse-drawer__section" aria-labelledby="sell-drawer-state">
                <h3 id="sell-drawer-state" className="mp-browse-drawer__section-title">
                  Ticket state
                </h3>
                <label className="mp-browse-toolbar__field" htmlFor="sell-ticket-state">
                  <span className="mp-browse-toolbar__sort" style={{ marginBottom: 4 }}>
                    Show
                  </span>
                  <select id="sell-ticket-state" value={filter} onChange={(e) => setFilter(e.target.value)}>
                    <option value="all">All tickets</option>
                    <option value="available">Available to list</option>
                    <option value="listed">Listed tickets</option>
                    <option value="used">Used tickets</option>
                  </select>
                </label>
              </section>
            </div>
            <div className="mp-browse-drawer__footer">
              <button type="button" className="btn btn-outline btn-compact" onClick={() => setFilter('all')}>
                Reset filters
              </button>
              <button type="button" className="btn btn-secondary btn-compact" onClick={closeFiltersDrawer}>
                Done
              </button>
            </div>
          </div>
        </>,
        document.body
      )
    : null;

  if (loading && tickets.length === 0) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner"></div>
          <p>Loading your tickets...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div 
      className="sell-tickets-page ticket-ui"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      {!isMarketplaceRoute && (
        <div className="page-header">
          <div>
            <h2>Sell Tickets</h2>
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

      {error && (
        <div className="error-message">
          <div className="error-content">
            <span className="error-icon"><XCircle size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            {error}
          </div>
          <button 
            className="error-close"
            onClick={() => setError('')}
          >
            <X size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}

      {isMarketplaceRoute && user?.wallet && (
        <div
          className="card"
          style={{
            marginBottom: '1rem',
            padding: '1rem 1.1rem',
            border: '1px solid var(--border-subtle, rgba(148,163,184,0.35))',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', justifyContent: 'space-between' }}>
            <div>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <CircleDollarSign size={18} strokeWidth={1.8} aria-hidden />
                Marketplace proceeds
              </strong>
              <p style={{ margin: '6px 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                Sales credit the marketplace contract first. Withdraw accumulated ETH to your wallet (pull payment).
              </p>
              <p style={{ margin: '8px 0 0', fontWeight: 700 }}>
                Pending: {pendingWithdrawEth} ETH
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={withdrawBusy || Number(pendingWithdrawEth) <= 0}
              onClick={handleWithdrawMarketplace}
            >
              {withdrawBusy ? 'Withdrawing…' : 'Withdraw'}
            </button>
          </div>
        </div>
      )}

      {success && (
        <div className="success-message">
          <div className="success-content">
            <span className="success-icon"><CheckCircle2 size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            {success}
          </div>
          <button 
            className="success-close"
            onClick={() => setSuccess('')}
          >
            <X size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}

      <MarketplaceInsightsPanel
        title="Resale Discovery Intelligence"
        subtitle={discoveryPanelCopy.description}
        badgeText="Live inventory intelligence"
        headerRight={
          <button type="button" className="btn btn-outline" onClick={fetchTickets} disabled={selling}>
            <RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" />Refresh
          </button>
        }
        primary={{
          label: 'Scope',
          value: discoveryPanelCopy.titleNote,
          sub: 'Selling inventory insights grouped by event timeline.',
          pill: (
            <>
              <Ticket size={14} strokeWidth={1.8} style={{ marginRight: 4 }} aria-hidden="true" />
              Inventory readiness
            </>
          ),
          footLeft: (
            <>
              Available to sell:&nbsp;
              <strong>{isChooserMode ? stats.available : discoveryStats.available}</strong>
            </>
          ),
          footRight: (
            <>
              Listed:&nbsp;<strong>{isChooserMode ? stats.listed : discoveryStats.listed}</strong>
            </>
          ),
        }}
        miniCards={[
          {
            icon: <Ticket size={13} strokeWidth={1.8} aria-hidden="true" />,
            label: 'Available to sell',
            value: isChooserMode ? stats.available : discoveryStats.available,
            meta: isChooserMode ? 'Owned tickets ready for listing' : 'Ready for listing in this view',
          },
          {
            icon: <Wallet size={13} strokeWidth={1.8} aria-hidden="true" />,
            label: 'Currently listed',
            value: isChooserMode ? stats.listed : discoveryStats.listed,
            meta: isChooserMode ? 'Tickets already on market' : 'Listed in this view',
          },
          {
            icon: <BarChart3 size={13} strokeWidth={1.8} aria-hidden="true" />,
            label: discoveryPanelCopy.thirdLabel,
            value: discoveryPanelCopy.thirdValue,
            meta: discoveryPanelCopy.thirdHint,
          },
          {
            icon: <Clock3 size={13} strokeWidth={1.8} aria-hidden="true" />,
            label: 'View mode',
            value:
              mode === 'chooser'
                ? 'Classic picker'
                : mode === 'all'
                  ? 'Unified'
                  : mode === 'upcoming'
                    ? 'Upcoming'
                    : mode === 'past'
                      ? 'Past'
                      : 'Event',
            meta: 'Counts update with your current sell scope.',
          },
        ]}
        footerLeft={
          <>
            Scope: <strong>{discoveryPanelCopy.titleNote}</strong>
          </>
        }
        footerRight={
          <>
            <span className="resale-insights-footer-chip-dot" />
            Refresh pulls latest ownership and listing state.
          </>
        }
      />

      {isChooserMode ? (
        <div className="resale-discovery-panel card" style={{ marginTop: 14 }}>
          <div className="resale-discovery-head">
            <div>
              <h3>Choose Event Timeline</h3>
              <p>Pick ongoing/upcoming events or past events before opening event-specific tickets.</p>
            </div>
          </div>
          <div className="resale-destination-grid">
            <ResalePathCard
              variant="official"
              title="Ongoing / Upcoming Events"
              subtitle="Active Selling"
              description="Open event cards, then sell tickets for a selected active event."
              ctaLabel="Open ongoing"
              onClick={() => navigate('/marketplace/sell/upcoming')}
            />
            <ResalePathCard
              variant="resale"
              title="Past Events"
              subtitle="Archive Selling"
              description="Open past event cards, then manage tickets for a specific completed event."
              ctaLabel="Open past events"
              onClick={() => navigate('/marketplace/sell/past')}
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-outline" onClick={() => navigate('/marketplace/sell')}>
              Open unified sell hub
            </button>
          </div>
        </div>
      ) : (
      <>
          {isUnifiedHub && (
            <div className="filter-tabs card" style={{ marginTop: 14 }}>
              <div className="tabs" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                {[
                  { id: 'all', label: 'All timelines' },
                  { id: 'upcoming', label: 'Upcoming / ongoing' },
                  { id: 'past', label: 'Past / archive' },
                ].map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    className={`tab-btn ${sellTimelineSegment === chip.id ? 'active' : ''}`}
                    onClick={() => setSellTimelineSegment(chip.id)}
                  >
                    {chip.label}
                  </button>
                ))}
                <button
                  type="button"
                  className="tab-btn"
                  onClick={() => navigate('/marketplace/sell/timeline')}
                >
                  Classic timeline
                </button>
                <button
                  type="button"
                  ref={openBtnRef}
                  className="btn btn-outline btn-sm"
                  style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  aria-expanded={filtersOpen}
                  onClick={() => setFiltersOpen(true)}
                >
                  <SlidersHorizontal size={14} strokeWidth={1.8} aria-hidden />
                  More filters
                  {sellFiltersActiveCount > 0 ? (
                    <span className="mp-browse-toolbar__badge" style={{ marginLeft: 4 }}>{sellFiltersActiveCount}</span>
                  ) : null}
                </button>
              </div>
            </div>
          )}
      <div className="sell-tickets-section">
        <div className="section-header">
          <h3>
            {isEventMode
              ? `Sell Tickets · ${eventNameMap[String(routeEventId)] || `Event #${routeEventId}`}`
              : 'Sell tickets'}
          </h3>
          <div className="section-actions">
            {!isUnifiedHub && (
              <button
                type="button"
                ref={openBtnRef}
                className="btn btn-outline"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen(true)}
              >
                <SlidersHorizontal size={14} strokeWidth={1.8} aria-hidden />
                More filters
                {sellFiltersActiveCount > 0 ? (
                  <span className="mp-browse-toolbar__badge" style={{ marginLeft: 6 }}>{sellFiltersActiveCount}</span>
                ) : null}
              </button>
            )}
          </div>
        </div>
        
        {timelineTickets.length === 0 ? (
          <div className="empty-state card ticket-empty-state">
            <div className="empty-icon">
              <Ticket size={34} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <p className="empty-title">No tickets found in this timeline</p>
            <p className="empty-description">
              Try another timeline filter or open tickets from upcoming events to list inventory.
            </p>
          </div>
        ) : (
          <div>
            {!isEventMode && (
              <div style={{ marginBottom: '1rem' }}>
                <ExpandingEventCards
                  items={groupedEntries.map(([key, group]) => {
                    const ev = eventDetailsMap[String(group.eventId)] || {};
                    const sellableCount = group.items.filter((t) => !t.isListed).length;
                    const merged = {
                      ...ev,
                      eventId: group.eventId,
                      name: group.eventName || ev.name,
                      venue: group.eventVenue ?? ev.venue,
                      date: group.eventDate || ev.date,
                    };
                    return buildExpandingEventCardItem(merged, {
                      metricsContext: 'sell',
                      sellableCount: sellableCount || group.items.length,
                      now: new Date(),
                    });
                  })}
                  defaultButtonLabel="Sell Tickets"
                  onSelect={(item) => navigate(`/marketplace/sell/event/${item.eventId}`)}
                />
              </div>
            )}

            {isEventMode || selectedGroup ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 12px' }}>
                  <h4 style={{ margin: 0, color: 'var(--text-primary)' }}>
                    {isEventMode
                      ? (eventNameMap[String(routeEventId)] || `Event #${routeEventId}`)
                      : selectedGroup.eventName}
                  </h4>
                  <span className="badge">{isEventMode ? timelineTickets.length : selectedGroup.items.length} tickets</span>
                </div>
                {listedInView.length > 0 && (filter === 'listed' || filter === 'all') && (
                  <div className="bulk-inventory-toolbar bulk-inventory-toolbar--listed">
                    <div className="bulk-inventory-toolbar__head">
                      <div className="bulk-inventory-toolbar__title">
                        <span className="bulk-inventory-toolbar__title-icon" aria-hidden>
                          <Wallet size={22} strokeWidth={1.75} />
                        </span>
                        <div>
                          <strong>Manage listed tickets</strong>
                          <p className="bulk-inventory-toolbar__subtitle">
                            Use checkboxes on cards to select tickets in this view, then delist or run a batch price update.
                          </p>
                        </div>
                      </div>
                      <div className="bulk-inventory-summary">
                        <span className="bulk-inventory-summary__chip bulk-inventory-summary__chip--primary">
                          {listedBulkSelectedIds.length} selected
                        </span>
                        <span className="bulk-inventory-summary__chip">
                          {listedInView.length} listed in view
                        </span>
                      </div>
                    </div>
                    <div className="bulk-inventory-toolbar__actions bulk-inventory-toolbar__actions--start">
                      <button
                        type="button"
                        className="btn btn-warning btn-sm"
                        disabled={selling || listedBulkSelectedIds.length === 0}
                        onClick={handleListedBulkDelist}
                      >
                        Delist selected
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={selling || listedBulkSelectedIds.length === 0}
                        onClick={openListedBulkPriceModal}
                      >
                        Update selected prices
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={selling}
                        onClick={() => setListedBulkSelectedIds(listedInView.map((t) => t.tokenId))}
                      >
                        Select all listed (view)
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={selling}
                        onClick={() => setListedBulkSelectedIds([])}
                      >
                        Clear selection
                      </button>
                    </div>
                    <p className="bulk-inventory-toolbar__footnote">
                      Delist: ≤{MARKETPLACE_MAX_CANCEL_BATCH} per tx. Batch price updates: ≥{MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH}{' '}
                      listings (gas preview), ≤{MARKETPLACE_MAX_PRICE_UPDATE_BATCH} per tx.
                    </p>
                  </div>
                )}
                {listableInView.length > 0 && (
                  <div className="bulk-inventory-toolbar">
                    <div className="bulk-inventory-toolbar__head">
                      <div className="bulk-inventory-toolbar__title">
                        <span className="bulk-inventory-toolbar__title-icon" aria-hidden>
                          <List size={22} strokeWidth={1.75} />
                        </span>
                        <div>
                          <strong>Bulk listing</strong>
                          <p className="bulk-inventory-toolbar__subtitle">
                            One price applies to every ticket you select. Use quick presets or checkboxes on each card—custom
                            selections are supported.
                          </p>
                        </div>
                      </div>
                      <div className="bulk-inventory-summary">
                        <span className="bulk-inventory-summary__chip bulk-inventory-summary__chip--primary">
                          {bulkSelectedTokenIds.length} selected
                        </span>
                        <span className="bulk-inventory-summary__chip">
                          {listableOrderedIds.length} listable in view
                        </span>
                        {prefixSelectionLen === null && bulkSelectedTokenIds.length > 0 && (
                          <span className="bulk-inventory-summary__chip bulk-inventory-summary__chip--muted">Custom selection</span>
                        )}
                        {bulkEstimatedListingEth != null && (
                          <span
                            className="bulk-inventory-summary__chip"
                            title="Listing price × selected count"
                          >
                            ~{bulkEstimatedListingEth.toLocaleString(undefined, { maximumFractionDigits: 6 })} ETH total
                          </span>
                        )}
                        {bulkSelectedTokenIds.length > 0 && (
                          <span
                            className="bulk-inventory-summary__chip"
                            title={`Up to ${MARKETPLACE_MAX_LIST_BATCH} tickets per on-chain batch`}
                          >
                            ≤{bulkBatchTxPreview} batch{bulkBatchTxPreview === 1 ? '' : 'es'} @ {MARKETPLACE_MAX_LIST_BATCH}/tx
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="bulk-inventory-toolbar__grid">
                      <div className="bulk-inventory-stack">
                        <div className="bulk-inventory-field">
                          <span className="bulk-inventory-field__label">Quick select</span>
                          <div className="bulk-inventory-quick-row bulk-inventory-quick-row--flush">
                            {[5, 10, 25, 50].map((n) => (
                              <button
                                key={n}
                                type="button"
                                className="bulk-inventory-pill bulk-inventory-pill--compact"
                                onClick={() => applyFirstNCount(Math.min(n, listableOrderedIds.length))}
                                disabled={selling || listableOrderedIds.length === 0}
                              >
                                First {n}
                              </button>
                            ))}
                            <button
                              type="button"
                              className="bulk-inventory-pill bulk-inventory-pill--accent bulk-inventory-pill--compact"
                              onClick={selectAllListable}
                              disabled={selling || listableOrderedIds.length === 0}
                            >
                              Max ({listableOrderedIds.length})
                            </button>
                          </div>
                        </div>
                        <div className="bulk-inventory-field">
                          <span className="bulk-inventory-field__label">Expand selection</span>
                          <div className="bulk-inventory-qty__row">
                            {[5, 10, 25].map((n) => (
                              <button
                                key={`add-${n}`}
                                type="button"
                                className="bulk-inventory-pill bulk-inventory-pill--outline bulk-inventory-pill--compact"
                                onClick={() => expandBy(n)}
                                disabled={selling || bulkSelectedTokenIds.length >= listableOrderedIds.length}
                              >
                                +{n}
                              </button>
                            ))}
                            <input
                              type="text"
                              className="bulk-inventory-qty__input"
                              inputMode="numeric"
                              value={bulkQtyInput}
                              onChange={(e) => setBulkQtyInput(e.target.value.replace(/[^\d]/g, ''))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  applyQtyFromInput();
                                }
                              }}
                              placeholder="N"
                              disabled={selling}
                              aria-label="Select first N tickets by number"
                            />
                            <button
                              type="button"
                              className="bulk-inventory-pill bulk-inventory-pill--outline bulk-inventory-pill--compact bulk-inventory-apply-btn"
                              onClick={applyQtyFromInput}
                              disabled={selling || listableOrderedIds.length === 0}
                            >
                              Set first N
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="bulk-inventory-field bulk-inventory-field--price">
                        <label className="bulk-inventory-field__label" htmlFor="bulk-listing-price-eth">
                          Listing price (ETH)
                        </label>
                        <div className="input-with-symbol">
                          <input
                            id="bulk-listing-price-eth"
                            type="text"
                            inputMode="decimal"
                            value={bulkPriceInput}
                            onChange={(e) => handleBulkPriceChange(e.target.value)}
                            placeholder="e.g. 0.1"
                            disabled={selling}
                            aria-invalid={Boolean(bulkPriceError)}
                            aria-label="Bulk listing price in ETH"
                          />
                          <span className="input-symbol">ETH</span>
                        </div>
                        {bulkPriceError && <span className="bulk-inventory-field__error">{bulkPriceError}</span>}
                      </div>
                    </div>

                    <div className="bulk-inventory-toolbar__actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={selling || listableOrderedIds.length === 0}
                        onClick={selectAllListable}
                      >
                        Select all listable
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={selling || bulkSelectedTokenIds.length === 0}
                        onClick={clearBulkSelection}
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm bulk-inventory-list-cta"
                        onClick={handleBulkListPrepare}
                        disabled={
                          selling ||
                          bulkListConfirmLoading ||
                          bulkSelectedTokenIds.length === 0 ||
                          !bulkPriceInput ||
                          Boolean(bulkPriceError)
                        }
                      >
                        {bulkListConfirmLoading ? (
                          <>
                            <span className="loading-spinner" />
                            Estimating…
                          </>
                        ) : selling && bulkListingProgress ? (
                          <>
                            <span className="loading-spinner" />
                            {bulkListingProgress.mode === 'legacy'
                              ? `Listing ${bulkListingProgress.current}/${bulkListingProgress.total}`
                              : `Batch ${bulkListingProgress.current}/${bulkListingProgress.total}`}
                          </>
                        ) : (
                          <>
                            Review & list {bulkSelectedTokenIds.length} ticket
                            {bulkSelectedTokenIds.length === 1 ? '' : 's'}
                          </>
                        )}
                      </button>
                    </div>
                    <p className="bulk-inventory-toolbar__footnote">
                      Same pattern as listed-ticket tools: toolbar + card checkboxes. <strong>Review & list</strong> runs gas
                      simulation (same as mint), then wallet confirmations. Up to {MARKETPLACE_MAX_LIST_BATCH} per batch; legacy
                      listing caps at {LEGACY_BULK_LIST_MAX_TICKETS} one-by-one. Approval may be required once for the collection.
                    </p>
                  </div>
                )}
                <div className="sell-tickets-grid">
                  {(isEventMode ? timelineTickets : selectedGroup.items).map(ticket => (
              <div key={ticket.tokenId} className="card sell-ticket-card">
                <div className="ticket-header">
                  <div className="ticket-title-row" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {!ticket.isUsed && !ticket.isListed && !ticketLifecycleBlocksSecondaryMarketActions(ticket) && (
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          cursor: selling ? 'default' : 'pointer',
                          margin: 0,
                        }}
                        title="Include in bulk list"
                      >
                        <input
                          type="checkbox"
                          checked={bulkSelectedSet.has(ticket.tokenId)}
                          onChange={() => toggleBulkToken(ticket.tokenId)}
                          disabled={selling}
                          aria-label={`Select ticket ${ticket.tokenId} for bulk listing`}
                        />
                      </label>
                    )}
                    {!ticket.isUsed &&
                      ticket.isListed &&
                      (filter === 'listed' || filter === 'all') &&
                      !ticketLifecycleBlocksSecondaryMarketActions(ticket) && (
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          cursor: selling ? 'default' : 'pointer',
                          margin: 0,
                        }}
                        title="Include in batch delist or price update"
                      >
                        <input
                          type="checkbox"
                          checked={listedBulkSet.has(ticket.tokenId)}
                          onChange={() => toggleListedBulkToken(ticket.tokenId)}
                          disabled={selling}
                          aria-label={`Select listed ticket ${ticket.tokenId} for batch manage`}
                        />
                      </label>
                    )}
                    <h4 style={{ margin: 0, flex: '1 1 auto' }}>Ticket #{ticket.tokenId}</h4>
                    <div className="ticket-status">
                      {ticket.isListed ? (
                        <span className="status-badge listed">
                          <span className="badge-icon"><Wallet size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                          Listed
                        </span>
                      ) : ticket.isUsed ? (
                        <span className="status-badge used">
                          <span className="badge-icon"><CheckCircle2 size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                          Used
                        </span>
                      ) : (
                        <span className="status-badge available">
                          <span className="badge-icon"><Ticket size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                          Available
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="ticket-meta">
                    <div className="meta-item">
                      <span className="meta-label">Event Name</span>
                      <span
                        className="meta-value ticket-event-name"
                        title={eventNameMap[String(ticket.eventId)] || ticket.eventName || `Event #${ticket.eventId}`}
                      >
                        {eventNameMap[String(ticket.eventId)] || ticket.eventName || `Event #${ticket.eventId}`}
                      </span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">Event ID</span>
                      <span className="meta-value">#{ticket.eventId}</span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">Created</span>
                      <span className="meta-value">{formatDate(ticket.createdAt)}</span>
                    </div>
                    {ticket.isUsed && ticket.usedAt && (
                      <div className="meta-item">
                        <span className="meta-label">Used</span>
                        <span className="meta-value">{formatDate(ticket.usedAt)}</span>
                      </div>
                    )}
                  </div>
                  
                  <div className="ticket-stats">
                    <div className="stat-item">
                      <span className="stat-label">Resales</span>
                      <div className="stat-value">
                        <span className={`resale-count ${
                          ticket.resaleCount >= ticket.maxResales ? 'error' : 'success'
                        }`}>
                          {ticket.resaleCount}/{ticket.maxResales}
                        </span>
                        {ticket.resaleCount >= ticket.maxResales && (
                          <span className="resale-warning">(Max reached)</span>
                        )}
                      </div>
                    </div>
                    {ticket.isListed && ticket.currentListing && (
                      <div className="stat-item">
                        <span className="stat-label">Listed Price</span>
                        <div className="stat-value price">
                          {ticket.currentListing.price} ETH
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                
                {!ticket.isUsed && (
                  <div className="selling-interface">
                    {ticketLifecycleBlocksSecondaryMarketActions(ticket) && !ticket.isListed ? (
                      <div className="used-notice">
                        <div className="notice-content">
                          <span className="notice-icon"><XCircle size={16} strokeWidth={1.8} aria-hidden="true" /></span>
                          <div className="notice-text">
                            <strong>Not eligible to list</strong>
                            <p>
                              This ticket is in a refund or collectible-only lifecycle state. New marketplace listings are not
                              available; your NFT ownership is unchanged.
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : ticket.isListed ? (
                      <div className="listed-controls">
                        <div className="current-listing">
                          <div className="listing-info">
                            <span className="info-label">Listing ask:</span>
                            <span className="info-value">{ticket.currentListing.price} ETH</span>
                          </div>
                          <div className="listing-info">
                            <span className="info-label">On-chain listing ceiling:</span>
                            <span className="info-value">
                              {ticket.currentListing.maxPrice === '0' ? 'No limit' : `${ticket.currentListing.maxPrice} ETH`}
                            </span>
                          </div>
                        </div>

                        {ticketLifecycleBlocksSecondaryMarketActions(ticket) ? (
                          <div className="listing-actions">
                            <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', marginBottom: 12, lineHeight: 1.5 }}>
                              Refund or collectible-only state: price updates are disabled. You can still cancel the listing if
                              you need to clear marketplace escrow.
                            </p>
                            <div className="action-buttons">
                              <button
                                className="btn btn-warning"
                                onClick={() => handleCancelListing(ticket)}
                                disabled={selling && activeTokenAction === ticket.tokenId}
                              >
                                <span className="btn-icon"><Trash2 size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                                Cancel Listing
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="listing-actions">
                            <div className="price-update">
                              <label>Update Price (ETH)</label>
                              <div className="input-with-symbol">
                                <input
                                  type="number"
                                  placeholder="e.g. 0.0850"
                                  value={priceInputs[ticket.tokenId] || ''}
                                  onChange={(e) => handlePriceChange(ticket.tokenId, e.target.value)}
                                  aria-invalid={Boolean(priceErrors[ticket.tokenId])}
                                  aria-label={`Update listing price for ticket ${ticket.tokenId}`}
                                  min="0"
                                  step="0.0001"
                                  disabled={selling && activeTokenAction === ticket.tokenId}
                                />
                                <span className="input-symbol">ETH</span>
                              </div>
                              {priceErrors[ticket.tokenId] && (
                                <div style={{ color: 'var(--danger-dark)', fontSize: '12px', marginTop: '6px' }}>
                                  {priceErrors[ticket.tokenId]}
                                </div>
                              )}
                              <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: 8, lineHeight: 1.45 }}>
                                Each new price must respect the organizer&apos;s ceiling ({formatEffectiveListingPriceCap(ticket.maxResalePrice)}).
                                Updating the ask does <strong>not</strong> consume a resale slot — only completed purchases do.
                              </p>
                            </div>

                            <div className="action-buttons">
                              <button
                                className="btn btn-primary"
                                onClick={() => {
                                  const newPrice = priceInputs[ticket.tokenId];
                                  if (newPrice && isValidEthLikePrice(newPrice)) {
                                    handleUpdatePrice(ticket, newPrice);
                                  } else {
                                    setError('Please enter a valid price before updating.');
                                  }
                                }}
                                disabled={selling || !priceInputs[ticket.tokenId] || Boolean(priceErrors[ticket.tokenId])}
                              >
                                {selling && activeTokenAction === ticket.tokenId ? (
                                  <>
                                    <span className="loading-spinner" />
                                    Updating...
                                  </>
                                ) : (
                                  <>
                                    <span className="btn-icon"><TrendingUp size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                                    Update Price
                                  </>
                                )}
                              </button>

                              <button
                                className="btn btn-warning"
                                onClick={() => handleCancelListing(ticket)}
                                disabled={selling && activeTokenAction === ticket.tokenId}
                              >
                                <span className="btn-icon"><Trash2 size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                                Cancel Listing
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="list-controls">
                        <div className="price-suggestion">
                          <div className="suggestion-copy">
                            <span className="suggestion-label">Recommended Market Price</span>
                            <span className="suggestion-value">{getSuggestedPrice(ticket)} ETH</span>
                          </div>
                          <button 
                            className="btn btn-sm btn-outline suggestion-use-btn"
                            onClick={() => handlePriceChange(ticket.tokenId, getSuggestedPrice(ticket))}
                          >
                            Apply
                          </button>
                        </div>
                        <p className="price-cap-note">
                          Organizer listing ceiling: <strong>{getMaxResalePriceDisplay(ticket)}</strong>
                        </p>
                        <p className="price-cap-note" style={{ marginTop: 6 }}>
                          Resale cap (mint rule): <strong>{formatMaxResalesAllowed(ticket.maxResales)}</strong> · Completed:{' '}
                          <strong>{ticket.resaleCount ?? 0}</strong>
                        </p>
                        
                        <div className="price-input">
                          <label>Listing Price (ETH)</label>
                          <div className="input-with-symbol">
                            <input
                              type="number"
                              placeholder={ticket.resaleCount >= ticket.maxResales ? '' : 'Set listing price (ETH)'}
                              className={ticket.resaleCount >= ticket.maxResales ? 'limit-reached-input' : ''}
                              value={priceInputs[ticket.tokenId] || ''}
                              onChange={(e) => handlePriceChange(ticket.tokenId, e.target.value)}
                              aria-invalid={Boolean(priceErrors[ticket.tokenId])}
                              aria-label={`Listing price for ticket ${ticket.tokenId}`}
                              min="0"
                              step="0.0001"
                              disabled={selling || ticket.resaleCount >= ticket.maxResales}
                            />
                            <span className="input-symbol">ETH</span>
                          </div>
                          {priceErrors[ticket.tokenId] && (
                            <div style={{ color: 'var(--danger-dark)', fontSize: '12px', marginTop: '6px' }}>
                              {priceErrors[ticket.tokenId]}
                            </div>
                          )}
                        </div>
                        
                        <button
                          className="btn btn-primary"
                          onClick={() => {
                            const price = priceInputs[ticket.tokenId];
                            if (price && isValidEthLikePrice(price)) {
                              handleListTicket(ticket, price);
                            } else {
                              setError('Please enter a valid listing price before submitting.');
                            }
                          }}
                          disabled={selling || ticket.resaleCount >= ticket.maxResales || !priceInputs[ticket.tokenId] || Boolean(priceErrors[ticket.tokenId])}
                        >
                          {ticket.resaleCount >= ticket.maxResales ? (
                            'Resale Limit Reached'
                          ) : selling && activeTokenAction === ticket.tokenId ? (
                            <>
                              <span className="loading-spinner" />
                              Listing...
                            </>
                          ) : (
                            <>
                              <span className="btn-icon"><Wallet size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                              List for Sale
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
                
                {ticket.isUsed && (
                  <div className="used-notice">
                    <div className="notice-content">
                      <span className="notice-icon"><CheckCircle2 size={16} strokeWidth={1.8} aria-hidden="true" /></span>
                      <div className="notice-text">
                        <strong>Ticket Already Used</strong>
                        <p>This ticket cannot be listed as it has already been used for entry.</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
                </div>
                {listableInView.length > 0 && (
                  <div className="bulk-inventory-mobile-bar" aria-live="polite">
                    <div className="bulk-inventory-mobile-bar__inner">
                      <span className="bulk-inventory-mobile-bar__count">
                        {bulkSelectedTokenIds.length} selected
                        {bulkEstimatedListingEth != null && (
                          <span className="bulk-inventory-mobile-bar__eth">
                            {' '}
                            · ~{bulkEstimatedListingEth.toLocaleString(undefined, { maximumFractionDigits: 4 })} ETH
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm bulk-inventory-mobile-bar__cta"
                        onClick={handleBulkListPrepare}
                        disabled={
                          selling ||
                          bulkListConfirmLoading ||
                          bulkSelectedTokenIds.length === 0 ||
                          !bulkPriceInput ||
                          Boolean(bulkPriceError)
                        }
                      >
                        {bulkListConfirmLoading ? 'Estimating…' : 'Review & list'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="card" style={{ padding: '1.1rem', borderRadius: 12, color: 'var(--text-secondary)' }}>
                Select an event card above to view tickets for that event.
              </div>
            )}
          </div>
        )}
      </div>
      </>
      )}

      {/* Selling Tips */}
      <div className="selling-tips card">
        <h4>Selling Tips</h4>
        <div className="tips-grid">
          <div className="tip-item">
            <div className="tip-icon"><Wallet size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Price Competitively</strong>
              <p>Check similar tickets to set competitive prices</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><Clock3 size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Timing Matters</strong>
              <p>List closer to event date for better prices</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Resale Limits</strong>
              <p>Each ticket has a maximum resale limit</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><TrendingUp size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Price Updates</strong>
              <p>Adjust prices based on demand and time</p>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="quick-actions card">
        <h4>Quick Actions</h4>
        <div className="actions-grid">
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/marketplace/browse')}
          >
            <span className="action-icon"><ShoppingBag size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            Browse Tickets
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/dashboard')}
          >
            <span className="action-icon"><BarChart3 size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            Dashboard
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/marketplace/events')}
          >
            <span className="action-icon"><CalendarDays size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            Buy More Tickets
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/tickets')}
          >
            <span className="action-icon"><Ticket size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            View All Tickets
          </button>
        </div>
      </div>

      <MarketplaceBatchGasConfirmModal
        open={bulkListConfirmOpen && Boolean(bulkListConfirmData?.preview)}
        preview={bulkListConfirmData?.preview}
        variant="listing"
        onClose={closeBulkListConfirmModal}
        onConfirm={handleBulkListConfirmExecute}
      />

      <MarketplaceBatchGasConfirmModal
        open={listedPriceBatchGasOpen && Boolean(listedPriceBatchGasData?.preview)}
        preview={listedPriceBatchGasData?.preview}
        variant="priceUpdate"
        onClose={closeListedPriceBatchGasModal}
        onConfirm={handleListedPriceBatchGasConfirmExecute}
      />

      <ListingBatchPriceModal
        open={listedPriceModalOpen}
        onClose={() => !listedPriceModalBusy && setListedPriceModalOpen(false)}
        busy={listedPriceModalBusy}
        maxBatch={MARKETPLACE_MAX_PRICE_UPDATE_BATCH}
        batchUpdatesAvailable={listedPriceBatchSupported}
        title="Update listing prices"
        rows={listedBulkSelectedIds.map((tid) => {
          const t = ticketsToShow.find((x) => String(x.tokenId) === String(tid));
          return { tokenId: Number(tid), currentPrice: t?.currentListing?.price ?? '—' };
        })}
        onPrepareBatch={handleListedPriceModalPrepareBatch}
        onApplySequential={handleListedPriceModalSequential}
      />
      {sellFilterDrawer}
    </motion.div>
  );
};

export default SellTickets;