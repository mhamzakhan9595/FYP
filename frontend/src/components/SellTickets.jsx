import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useMarketplaceChrome } from '../hooks/useMarketplaceChrome.js';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, ticketsAPI } from '../services/api.js';
import blockchainService, {
  MARKETPLACE_MAX_LIST_BATCH,
  LEGACY_BULK_LIST_MAX_TICKETS,
} from '../services/blockchain.js';
import { sanitizeDecimalInput, isValidEthLikePrice } from '../utils/formValidation.js';
import {
  getOrderedListableTokenIds,
  selectFirstNTokens,
  expandSelectionByCount,
  getPrefixSelectionLength,
  shrinkSelectionOneFromOrderedEnd,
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
  Layers,
  Zap,
  Plus,
  Minus,
  Hash,
  CircleDollarSign,
} from 'lucide-react';
import '../EventManagement.css';
import "../AvailableEvents.css";
import "../Common.css";
import "../TicketDesignSystem.css";
import "../ResaleDiscovery.css";
import ExpandingEventCards from './ui/ExpandingEventCards';
import ResalePathCard from './ui/ResalePathCard';
import MarketplaceInsightsPanel from './ui/MarketplaceInsightsPanel';

const SellTickets = ({
  mode = 'chooser', // chooser | upcoming | past | event
} = {}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { eventId: routeEventId } = useParams();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selling, setSelling] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [realBalance, setRealBalance] = useState('');
  const [filter, setFilter] = useState('available'); // 'available', 'listed', 'all'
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
  const [eventNameMap, setEventNameMap] = useState({});
  const [eventDetailsMap, setEventDetailsMap] = useState({});
  const [selectedEventKey, setSelectedEventKey] = useState('');
  const isEventMode = mode === 'event' && Boolean(routeEventId);
  const isChooserMode = mode === 'chooser';
  const isMarketplaceRoute = location.pathname.startsWith('/marketplace');
  const { mergeChrome } = useMarketplaceChrome();

  const sellChrome = useMemo(() => {
    let title = 'Sell tickets';
    let subtitle = null;
    let backFallback = '/marketplace';

    if (isChooserMode) {
      subtitle = 'Choose timeline to open event inventory';
    } else if (isEventMode) {
      title = `Sell tickets · ${eventNameMap[String(routeEventId)] || `Event #${routeEventId}`}`;
      subtitle = 'List and manage resale for this event';
      backFallback = '/marketplace/sell/upcoming';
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
  }, [isChooserMode, isEventMode, mode, routeEventId, eventNameMap]);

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
        setSuccess(`Withdrawal sent. Tx: ${r.transactionHash}`);
        await refreshMarketplacePending();
      } else {
        setError(r.error || 'Withdraw failed');
      }
    } catch (e) {
      setError(e?.message || 'Withdraw failed');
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
        setSuccess(`🎉 Ticket listed on blockchain!\nTransaction: ${result.transactionHash}`);
        setTimeout(() => {
          fetchTickets();
          checkBalance();
        }, 3000);
      } else {
        setError(`❌ Listing failed: ${result.error}`);
      }
    } catch (error) {
      console.error('Error listing ticket:', error);
      setError('Failed to list ticket. Please try again.');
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
        setSuccess(`✅ Listing cancelled!\nTransaction: ${result.transactionHash}`);
        setTimeout(() => fetchTickets(), 3000);
      } else {
        setError(`❌ Failed to cancel: ${result.error}`);
      }
    } catch (error) {
      console.error('Cancel error:', error);
      setError('Failed to cancel listing');
    } finally {
      setSelling(false);
      setActiveTokenAction(null);
    }
  };

  const handleUpdatePrice = async (ticket, newPrice) => {
    try {
      setSelling(true);
      setActiveTokenAction(ticket.tokenId);
      setError('');
      
      // First cancel existing listing
      await blockchainService.cancelListing(ticket.tokenId);
      
      // Then create new listing with updated price
      const result = await blockchainService.listTicket(ticket.tokenId, newPrice);

      if (result.success) {
        setSuccess(`✅ Price updated!\nTransaction: ${result.transactionHash}`);
        setTimeout(() => fetchTickets(), 3000);
      } else {
        setError(`❌ Update failed: ${result.error}`);
      }
    } catch (error) {
      console.error('Update price error:', error);
      setError('Failed to update price');
    } finally {
      setSelling(false);
      setActiveTokenAction(null);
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
    const resaleMultiplier = Math.max(1 - (ticket.resaleCount / ticket.maxResales), 0.5);
    return (basePrice * resaleMultiplier).toFixed(4);
  };

  const getMaxResalePriceDisplay = (ticket) => {
    if (!ticket?.maxResalePrice || ticket.maxResalePrice === '0') return 'No price cap';
    return `${ticket.maxResalePrice} ETH max`;
  };

  const now = new Date();

  /** Tickets in the current page scope (chooser / upcoming / past / single event), ignoring list filter tabs. */
  const ticketMatchesDiscoveryScope = (ticket) => {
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
    return true;
  };

  const scopedTickets = tickets.filter(ticketMatchesDiscoveryScope);

  const filteredTickets = tickets.filter(ticket => {
    if (filter === 'available') return !ticket.isUsed && !ticket.isListed;
    if (filter === 'listed') return ticket.isListed;
    if (filter === 'used') return ticket.isUsed;
    return true; // 'all'
  });

  const timelineTickets = filteredTickets.filter((ticket) => {
    if (isEventMode) {
      return String(ticket.eventId) === String(routeEventId);
    }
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
    return true;
  });

  const groupedTickets = timelineTickets.reduce((acc, ticket) => {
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
  }, {});
  const groupedEntries = Object.entries(groupedTickets);
  const selectedGroup = groupedEntries.find(([key]) => key === selectedEventKey)?.[1] || null;

  useEffect(() => {
    if (!groupedEntries.length) {
      setSelectedEventKey('');
      return;
    }
    if (selectedEventKey && !groupedTickets[selectedEventKey]) {
      setSelectedEventKey('');
    }
  }, [selectedEventKey, groupedEntries.length, filter]);

  const ticketsToShow =
    isEventMode || selectedGroup
      ? isEventMode
        ? timelineTickets
        : selectedGroup.items
      : [];

  const listableInView = ticketsToShow.filter((t) => !t.isUsed && !t.isListed);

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
    setBulkSelectedTokenIds((prev) => prev.filter((id) => allowed.has(id)));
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

  const handleQtyStep = useCallback(
    (dir) => {
      if (dir > 0) {
        if (prefixSelectionLen !== null) {
          applyFirstNCount(Math.min(listableOrderedIds.length, prefixSelectionLen + 1));
        } else {
          expandBy(1);
        }
      } else if (bulkSelectedTokenIds.length > 0) {
        if (prefixSelectionLen !== null) {
          applyFirstNCount(Math.max(0, prefixSelectionLen - 1));
        } else {
          setBulkSelectedTokenIds(
            shrinkSelectionOneFromOrderedEnd(listableOrderedIds, bulkSelectedTokenIds)
          );
        }
      }
    },
    [prefixSelectionLen, listableOrderedIds, bulkSelectedTokenIds, applyFirstNCount, expandBy]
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
        setError(preview.error || 'Could not estimate listing fees.');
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
      setError(err?.message || 'Could not prepare bulk listing.');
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
            ? ` Tx: ${result.transactionHashes[0].slice(0, 18)}…`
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
        let errMsg = result.error || 'Listing failed';
        if (failures.length > 0) {
          errMsg += `. ${formatBulkFailureSummary(failures, 'Skipped (validation):')}`;
        }
        setError(errMsg);
      }

      await fetchTickets();
      checkBalance();
    } catch (err) {
      console.error('Bulk list error:', err);
      setError('Bulk listing interrupted. Try again or list individually.');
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
            value: mode === 'chooser' ? 'All owned tickets' : mode === 'upcoming' ? 'Upcoming' : mode === 'past' ? 'Past' : 'Event',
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
        </div>
      ) : (
      <>
          <div className="filter-tabs card">
            <div className="tabs">
              <button 
                className={`tab-btn ${filter === 'available' ? 'active' : ''}`}
                onClick={() => setFilter('available')}
              >
                <span className="tab-icon"><Ticket size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                Available ({discoveryStats.available})
              </button>
              <button 
                className={`tab-btn ${filter === 'listed' ? 'active' : ''}`}
                onClick={() => setFilter('listed')}
              >
                <span className="tab-icon"><Wallet size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                Listed ({discoveryStats.listed})
              </button>
              <button 
                className={`tab-btn ${filter === 'used' ? 'active' : ''}`}
                onClick={() => setFilter('used')}
              >
                <span className="tab-icon"><CheckCircle2 size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                Used ({discoveryStats.used})
              </button>
              <button 
                className={`tab-btn ${filter === 'all' ? 'active' : ''}`}
                onClick={() => setFilter('all')}
              >
                <span className="tab-icon"><List size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                All ({discoveryStats.total})
              </button>
              {isEventMode && (
                <button className="tab-btn" onClick={() => navigate('/marketplace/sell')}>
                  Sell Home
                </button>
              )}
            </div>
          </div>

      <div className="sell-tickets-section">
        <div className="section-header">
          <h3>
            {isEventMode
              ? `Sell Tickets · ${eventNameMap[String(routeEventId)] || `Event #${routeEventId}`}`
              : filter === 'available'
                ? 'Tickets Available for Sale'
                : filter === 'listed'
                  ? 'Your Active Listings'
                  : filter === 'used'
                    ? 'Used Tickets'
                    : 'All Your Tickets'}
            <span className="badge">{timelineTickets.length}</span>
          </h3>
          <div className="section-actions">
            <button 
              className="btn btn-outline"
              onClick={fetchTickets}
              disabled={selling}
            >
              {selling ? (
                <>
                  <span className="loading-spinner" />
                  Updating...
                </>
              ) : (
                <>
                  <span className="btn-icon"><RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                  Refresh
                </>
              )}
            </button>
          </div>
        </div>
        
        {timelineTickets.length === 0 ? (
          <div className="empty-state card ticket-empty-state">
            <div className="empty-icon">
              {filter === 'available' ? <Ticket size={34} strokeWidth={1.8} aria-hidden="true" /> : 
               filter === 'listed' ? <Wallet size={34} strokeWidth={1.8} aria-hidden="true" /> : 
               filter === 'used' ? <CheckCircle2 size={34} strokeWidth={1.8} aria-hidden="true" /> : <List size={34} strokeWidth={1.8} aria-hidden="true" />}
            </div>
            <p className="empty-title">
              {filter === 'available' ? 'No tickets available for sale' :
               filter === 'listed' ? 'No active listings' :
               filter === 'used' ? 'No used tickets' : 'No tickets found'}
            </p>
            <p className="empty-description">
              {filter === 'available' ? 'Purchase tickets from events to list them here' :
               filter === 'listed' ? 'List some tickets to see them here' :
               filter === 'used' ? 'Your used tickets will appear here' : 'Your tickets will appear here'}
            </p>
            {filter === 'available' && discoveryStats.total > 0 && (
              <button 
                className="btn btn-secondary"
                onClick={() => setFilter('all')}
              >
                View All Tickets
              </button>
            )}
          </div>
        ) : (
          <div>
            {!isEventMode && (
              <div style={{ marginBottom: '1rem' }}>
                <ExpandingEventCards
                  items={groupedEntries.map(([key, group]) => ({
                    id: key,
                    eventId: group.eventId,
                    eventName: group.eventName,
                    eventVenue: group.eventVenue || 'Venue unavailable',
                    eventDateLabel: group.eventDate ? new Date(group.eventDate).toLocaleString() : 'Date TBC',
                    ticketsCount: group.items.length,
                  }))}
                  defaultButtonLabel="Sell Tickets"
                  onSelect={(item) => navigate(`/marketplace/sell/event/${item.eventId}`)}
                />
              </div>
            )}

            {isEventMode || selectedGroup ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 12px' }}>
                  <h4 style={{ margin: 0, color: '#1f2937' }}>
                    {isEventMode
                      ? (eventNameMap[String(routeEventId)] || `Event #${routeEventId}`)
                      : selectedGroup.eventName}
                  </h4>
                  <span className="badge">{isEventMode ? timelineTickets.length : selectedGroup.items.length} tickets</span>
                </div>
                {listableInView.length > 0 && (
                  <div className="bulk-list-toolbar card bulk-inventory-toolbar">
                    <div className="bulk-inventory-toolbar__head">
                      <div className="bulk-inventory-toolbar__title">
                        <Layers size={18} strokeWidth={1.8} aria-hidden="true" />
                        <div>
                          <strong>Bulk listing · inventory</strong>
                          <p className="bulk-inventory-toolbar__subtitle">
                            Choose a quantity, quick range, or fine-tune with checkboxes. Selection is ordered by ticket #
                            (lowest first).
                          </p>
                        </div>
                      </div>
                      <div className="bulk-inventory-summary" aria-live="polite">
                        <span className="bulk-inventory-summary__chip bulk-inventory-summary__chip--primary">
                          <Hash size={14} strokeWidth={1.8} aria-hidden="true" />
                          {bulkSelectedTokenIds.length} selected
                          <span className="bulk-inventory-summary__of">
                            / {listableOrderedIds.length} listable
                          </span>
                        </span>
                        {prefixSelectionLen === null && bulkSelectedTokenIds.length > 0 && (
                          <span className="bulk-inventory-summary__chip bulk-inventory-summary__chip--muted">
                            Custom mix (manual)
                          </span>
                        )}
                        {bulkEstimatedListingEth != null && (
                          <span className="bulk-inventory-summary__chip" title="Listing price × selected count">
                            ~{bulkEstimatedListingEth.toLocaleString(undefined, { maximumFractionDigits: 6 })} ETH
                            exposure
                          </span>
                        )}
                        {bulkSelectedTokenIds.length > 0 && (
                          <span
                            className="bulk-inventory-summary__chip"
                            title={`When batch listing is available, up to ${MARKETPLACE_MAX_LIST_BATCH} tickets per on-chain batch`}
                          >
                            ≤{bulkBatchTxPreview} batch{bulkBatchTxPreview === 1 ? '' : 'es'} @{' '}
                            {MARKETPLACE_MAX_LIST_BATCH}/tx
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="bulk-inventory-toolbar__grid">
                      <label className="bulk-inventory-field">
                        <span className="bulk-inventory-field__label">Same price for all selected (ETH)</span>
                        <div className="input-with-symbol">
                          <input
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
                        {bulkPriceError && (
                          <span className="bulk-inventory-field__error">{bulkPriceError}</span>
                        )}
                      </label>

                      <div className="bulk-inventory-field bulk-inventory-qty">
                        <span className="bulk-inventory-field__label">Select first N tickets (by #)</span>
                        <div className="bulk-inventory-qty__row">
                          <button
                            type="button"
                            className="bulk-inventory-icon-btn"
                            onClick={() => handleQtyStep(-1)}
                            disabled={selling || bulkSelectedTokenIds.length === 0}
                            aria-label="Decrease selection by one"
                          >
                            <Minus size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                          <input
                            className="bulk-inventory-qty__input"
                            type="text"
                            inputMode="numeric"
                            value={bulkQtyInput}
                            onChange={(e) => setBulkQtyInput(e.target.value.replace(/[^\d]/g, ''))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                applyQtyFromInput();
                              }
                            }}
                            placeholder={`max ${listableOrderedIds.length}`}
                            disabled={selling}
                            aria-label="Number of tickets to select from the start of inventory"
                          />
                          <button
                            type="button"
                            className="bulk-inventory-icon-btn"
                            onClick={() => handleQtyStep(1)}
                            disabled={selling || bulkSelectedTokenIds.length >= listableOrderedIds.length}
                            aria-label="Increase selection by one"
                          >
                            <Plus size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary bulk-inventory-apply-btn"
                            onClick={applyQtyFromInput}
                            disabled={selling || listableOrderedIds.length === 0}
                          >
                            Apply
                          </button>
                        </div>
                        <div className="bulk-inventory-quick-row" role="group" aria-label="Quick select first N">
                          {[5, 10, 25, 50].map((n) => (
                            <button
                              key={n}
                              type="button"
                              className="bulk-inventory-pill"
                              onClick={() => applyFirstNCount(Math.min(n, listableOrderedIds.length))}
                              disabled={selling || listableOrderedIds.length === 0}
                            >
                              First {n}
                            </button>
                          ))}
                          <button
                            type="button"
                            className="bulk-inventory-pill bulk-inventory-pill--accent"
                            onClick={selectAllListable}
                            disabled={selling || listableOrderedIds.length === 0}
                          >
                            Max ({listableOrderedIds.length})
                          </button>
                        </div>
                        <div className="bulk-inventory-quick-row" role="group" aria-label="Add more tickets to selection">
                          <span className="bulk-inventory-quick-label">Add next</span>
                          {[5, 10, 25].map((n) => (
                            <button
                              key={`add-${n}`}
                              type="button"
                              className="bulk-inventory-pill bulk-inventory-pill--outline"
                              onClick={() => expandBy(n)}
                              disabled={selling || bulkSelectedTokenIds.length >= listableOrderedIds.length}
                            >
                              +{n}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="bulk-inventory-toolbar__actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={clearBulkSelection}
                        disabled={selling || bulkSelectedTokenIds.length === 0}
                      >
                        Clear selection
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary bulk-inventory-list-cta"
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
                            Estimating fee…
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
                      One marketplace approval covers this NFT collection when required. After you continue, you review
                      gas like a mint flow. With batch-enabled Marketplace, up to {MARKETPLACE_MAX_LIST_BATCH} tickets
                      share one on-chain batch; larger picks are split automatically. Without batch listing, only{' '}
                      {LEGACY_BULK_LIST_MAX_TICKETS} tickets can bulk-list (one confirmation each). Validation failures
                      are skipped and summarized above.
                    </p>
                  </div>
                )}
                <div className="sell-tickets-grid">
                  {(isEventMode ? timelineTickets : selectedGroup.items).map(ticket => (
              <div key={ticket.tokenId} className="card sell-ticket-card">
                <div className="ticket-header">
                  <div className="ticket-title-row" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {!ticket.isUsed && !ticket.isListed && (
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
                    {ticket.isListed ? (
                      <div className="listed-controls">
                        <div className="current-listing">
                          <div className="listing-info">
                            <span className="info-label">Current Price:</span>
                            <span className="info-value">{ticket.currentListing.price} ETH</span>
                          </div>
                          <div className="listing-info">
                            <span className="info-label">Max Allowed:</span>
                            <span className="info-value">
                              {ticket.currentListing.maxPrice === '0' ? 'No limit' : `${ticket.currentListing.maxPrice} ETH`}
                            </span>
                          </div>
                        </div>
                        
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
                              <div style={{ color: '#ef4444', fontSize: '12px', marginTop: '6px' }}>
                                {priceErrors[ticket.tokenId]}
                              </div>
                            )}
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
                          Max resale price: <strong>{getMaxResalePriceDisplay(ticket)}</strong>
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
                            <div style={{ color: '#ef4444', fontSize: '12px', marginTop: '6px' }}>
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
              <div className="card" style={{ padding: '1.1rem', borderRadius: 12, color: '#475569' }}>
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

      {bulkListConfirmOpen && bulkListConfirmData?.preview && (
        <div
          className="mint-gas-modal-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeBulkListConfirmModal();
          }}
        >
          <div
            className="mint-gas-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-list-gas-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 id="bulk-list-gas-modal-title">Confirm bulk listing & network fee</h4>

            <div className="mint-gas-modal__fee-alert">
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <Zap size={20} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <div>
                  <span style={{ fontWeight: 700, display: 'block', marginBottom: 6, color: '#fef3c7' }}>
                    Network fee (gas) will be deducted from your wallet
                  </span>
                  Listing moves each NFT into the marketplace escrow on-chain. Gas is separate from your listing price.
                  Your wallet shows the exact upper bound before each signature.
                </div>
              </div>
            </div>

            <dl className="mint-gas-modal__stats">
              <dt>Tickets to list</dt>
              <dd>{bulkListConfirmData.preview.tickets}</dd>

              {bulkListConfirmData.preview.mode === 'batch' ? (
                <>
                  <dt>Wallet confirmations (batches)</dt>
                  <dd>{bulkListConfirmData.preview.batches}</dd>
                  <dt>Estimated gas (first batch simulation)</dt>
                  <dd>{Number(bulkListConfirmData.preview.estimatedGas).toLocaleString()} units</dd>
                  <dt>Gas limit we’ll request (first batch)</dt>
                  <dd>
                    {Number(bulkListConfirmData.preview.gasLimitWithBuffer).toLocaleString()} units (includes safety
                    buffer)
                  </dd>
                  <dt>Approximate max network fee (all batches, rough)</dt>
                  <dd>
                    {bulkListConfirmData.preview.approxTotalFeeEth != null
                      ? `${Number(bulkListConfirmData.preview.approxTotalFeeEth).toLocaleString(undefined, {
                          maximumFractionDigits: 8,
                          minimumFractionDigits: 0,
                        })} ETH`
                      : '— your wallet will show the exact amount before signing'}
                  </dd>
                </>
              ) : (
                <>
                  <dt>Wallet confirmations</dt>
                  <dd>{bulkListConfirmData.preview.walletConfirmations} (one per ticket)</dd>
                  <dt>Estimated gas (single listing simulation)</dt>
                  <dd>{Number(bulkListConfirmData.preview.estimatedGasPerTx).toLocaleString()} units</dd>
                  <dt>Gas limit per listing (buffered)</dt>
                  <dd>{Number(bulkListConfirmData.preview.gasLimitWithBufferPerTx).toLocaleString()} units</dd>
                  <dt>Approximate max network fee (all listings, rough)</dt>
                  <dd>
                    {bulkListConfirmData.preview.approxTotalFeeEth != null
                      ? `${Number(bulkListConfirmData.preview.approxTotalFeeEth).toLocaleString(undefined, {
                          maximumFractionDigits: 8,
                          minimumFractionDigits: 0,
                        })} ETH`
                      : '— your wallet will show each fee before signing'}
                  </dd>
                </>
              )}

              <dt>Network gas ceiling (per transaction)</dt>
              <dd>{Number(bulkListConfirmData.preview.safeGasCeiling).toLocaleString()} units</dd>
            </dl>

            {bulkListConfirmData.preview.needsApprovalFirst && (
              <p style={{ fontSize: 13, color: '#fcd34d', margin: '0 0 12px', lineHeight: 1.45 }}>
                You may need to approve the marketplace for your NFTs first — that can be an extra transaction before
                listings run.
              </p>
            )}

            <p style={{ fontSize: 12, color: '#94a3b8', lineHeight: 1.45, margin: '0 0 14px' }}>
              {bulkListConfirmData.preview.feeDetailNote}
            </p>

            {bulkListConfirmData.preview.mode === 'batch' && bulkListConfirmData.preview.exceedsBlockLimit && (
              <div className="mint-gas-modal__block-error">
                This batch is too large for one transaction on this network (gas would exceed the block limit).
                {bulkListConfirmData.preview.suggestedMaxTickets != null && (
                  <>
                    {' '}
                    Try selecting about <strong>{bulkListConfirmData.preview.suggestedMaxTickets}</strong> tickets or
                    fewer per batch.
                  </>
                )}
              </div>
            )}

            <div className="mint-gas-modal__actions">
              <button
                type="button"
                className="web3-primary-submit"
                onClick={closeBulkListConfirmModal}
                style={{
                  padding: '10px 18px',
                  background: 'rgba(51, 65, 85, 0.95)',
                  border: '1px solid rgba(148,163,184,0.35)',
                  color: '#e2e8f0',
                  borderRadius: '10px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="web3-primary-submit"
                onClick={handleBulkListConfirmExecute}
                disabled={
                  bulkListConfirmData.preview.mode === 'batch' &&
                  bulkListConfirmData.preview.exceedsBlockLimit
                }
                style={{
                  padding: '10px 18px',
                  background:
                    bulkListConfirmData.preview.mode === 'batch' &&
                    bulkListConfirmData.preview.exceedsBlockLimit
                      ? '#4b4f7c'
                      : '#6366f1',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '10px',
                  fontWeight: 600,
                  cursor:
                    bulkListConfirmData.preview.mode === 'batch' &&
                    bulkListConfirmData.preview.exceedsBlockLimit
                      ? 'not-allowed'
                      : 'pointer',
                }}
              >
                Proceed in wallet
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default SellTickets;