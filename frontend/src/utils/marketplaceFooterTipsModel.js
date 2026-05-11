import {
  Wallet,
  Clock3,
  RefreshCw,
  TrendingUp,
  LayoutGrid,
  Search,
  ShieldCheck,
  Sparkles,
  CalendarDays,
  MapPin,
  Radio,
} from 'lucide-react';

/** @typedef {{ Icon: import('react').ElementType, title: string, body: string }} FooterTip */

/**
 * @param {string} pathname
 * @returns {{ segment: string, tipsTitle: string, tips: FooterTip[], quickTitle: string } | null}
 */
export function getMarketplaceFooterTipsModel(pathname) {
  if (!pathname || !pathname.startsWith('/marketplace')) return null;

  const sellTips = [
    {
      Icon: Wallet,
      title: 'Price Competitively',
      body: 'Check similar tickets to set competitive prices',
    },
    {
      Icon: Clock3,
      title: 'Timing Matters',
      body: 'List closer to event date for better prices',
    },
    {
      Icon: RefreshCw,
      title: 'Resale Limits',
      body: 'Each ticket has a maximum resale limit',
    },
    {
      Icon: TrendingUp,
      title: 'Price Updates',
      body: 'Adjust prices based on demand and time',
    },
  ];

  if (pathname === '/marketplace') {
    return {
      segment: 'overview',
      tipsTitle: 'Marketplace tips',
      tips: [
        {
          Icon: LayoutGrid,
          title: 'Use the hub',
          body: 'Overview links you to browse, events, selling, listings, and the live feed in one rhythm.',
        },
        {
          Icon: Search,
          title: 'Shop both lanes',
          body: 'Official mints and fan resale share the same verification bar — compare before you buy.',
        },
        {
          Icon: ShieldCheck,
          title: 'Verify on-chain',
          body: 'Confirm wallet, network, and listing state so every checkout matches what you expect.',
        },
        {
          Icon: Sparkles,
          title: 'Watch momentum',
          body: 'Trending strips and the feed surface fresh inventory without noisy crypto theatrics.',
        },
      ],
      quickTitle: 'Quick Actions',
    };
  }

  if (pathname.startsWith('/marketplace/browse')) {
    return {
      segment: 'browse',
      tipsTitle: 'Buying tips',
      tips: [
        {
          Icon: Search,
          title: 'Scan comparable seats',
          body: 'Filter by event, type, and price — similar rows help you judge fair resale.',
        },
        {
          Icon: ShieldCheck,
          title: 'Read listing health',
          body: 'Lifecycle chips summarize whether the drop is live, archived, or collectible-only.',
        },
        {
          Icon: CalendarDays,
          title: 'Check doors open',
          body: 'Match date and venue to your plans before you commit gas to a purchase.',
        },
        {
          Icon: Sparkles,
          title: 'Balance official vs resale',
          body: 'Official lanes track organizer supply; resale highlights peer liquidity.',
        },
      ],
      quickTitle: 'Quick Actions',
    };
  }

  if (pathname.startsWith('/marketplace/events') || /^\/marketplace\/event\//.test(pathname)) {
    return {
      segment: 'events',
      tipsTitle: 'Discovery tips',
      tips: [
        {
          Icon: CalendarDays,
          title: 'Timeline first',
          body: 'Upcoming and past archives split stress — pick the lens that matches your ticket hunt.',
        },
        {
          Icon: MapPin,
          title: 'Anchor on venue',
          body: 'City and room context keep large calendars scannable when tours stack up.',
        },
        {
          Icon: Sparkles,
          title: 'Feel the drop',
          body: 'Poster-style cards highlight category energy so concerts feel different from conferences.',
        },
        {
          Icon: Search,
          title: 'Jump to inventory',
          body: 'Open an event page, then dive straight into verified browse for that show.',
        },
      ],
      quickTitle: 'Quick Actions',
    };
  }

  if (pathname.startsWith('/marketplace/sell')) {
    return {
      segment: 'sell',
      tipsTitle: 'Selling Tips',
      tips: sellTips,
      quickTitle: 'Quick Actions',
    };
  }

  if (pathname.startsWith('/marketplace/my-listings')) {
    return {
      segment: 'my-listings',
      tipsTitle: 'Selling Tips',
      tips: sellTips,
      quickTitle: 'Quick Actions',
    };
  }

  if (pathname.startsWith('/marketplace/activity')) {
    return {
      segment: 'activity',
      tipsTitle: 'Feed tips',
      tips: [
        {
          Icon: Radio,
          title: 'Read the pulse',
          body: 'Chronological activity shows what just listed, sold, or repriced across the marketplace.',
        },
        {
          Icon: TrendingUp,
          title: 'Spot velocity',
          body: 'Bursts of movement hint at demand — cross-check in browse before you buy.',
        },
        {
          Icon: Clock3,
          title: 'Time-box research',
          body: 'Use the feed as a signal, then open the event rail for slower, larger comparisons.',
        },
        {
          Icon: ShieldCheck,
          title: 'Trust receipts',
          body: 'Each row ties back to on-chain state — follow through to wallets when something matters.',
        },
      ],
      quickTitle: 'Quick Actions',
    };
  }

  return {
    segment: 'default',
    tipsTitle: 'Marketplace tips',
    tips: [
      {
        Icon: LayoutGrid,
        title: 'Stay oriented',
        body: 'Use the marketplace subnav to jump between discovery, inventory, and live signals.',
      },
      {
        Icon: Search,
        title: 'Keep comparing',
        body: 'Browse lanes stay sorted and filterable so you never guess at price fairness.',
      },
      {
        Icon: CalendarDays,
        title: 'Plan ahead',
        body: 'Events pages separate upcoming energy from completed archives for cleaner decisions.',
      },
      {
        Icon: Wallet,
        title: 'List deliberately',
        body: 'Sell surfaces show resale headroom and limits before you send an on-chain listing.',
      },
    ],
    quickTitle: 'Quick Actions',
  };
}
