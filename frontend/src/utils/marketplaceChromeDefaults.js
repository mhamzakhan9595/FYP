/**
 * Default shell chrome for marketplace routes before child pages apply overrides.
 * Top-level hub sections hide Back (subnav + browser history suffice); nested scopes show Back.
 * @param {string} pathname
 * @returns {{ title: string, subtitle: string | null, showBack: boolean, backFallback: string, actions: null }}
 */
export function defaultChromeForPath(pathname) {
  const base = {
    title: 'Marketplace',
    subtitle: null,
    showBack: false,
    backFallback: '/marketplace',
    actions: null,
  };

  if (pathname === '/marketplace') {
    return {
      ...base,
      title: '',
      subtitle: null,
      backFallback: '/dashboard',
    };
  }

  if (pathname === '/marketplace/browse') {
    return {
      ...base,
      title: '',
      subtitle: null,
    };
  }

  // if (pathname.startsWith('/marketplace/browse/official')) {
  //   return {
  //     ...base,
  //     title: 'Official inventory',
  //     subtitle: 'Primary listings from organizers',
  //     backFallback: '/marketplace/browse',
  //     showBack: true,
  //   };
  // }
if (pathname.startsWith('/marketplace/browse/official')) {
  return {
    ...base,
    title: '',
    subtitle: null,
    backFallback: '/marketplace/browse',
    showBack: false,
  };
}
  // if (pathname.startsWith('/marketplace/browse/resale')) {
  //   return {
  //     ...base,
  //     title: 'Community resale',
  //     subtitle: 'Peer-to-peer verified listings',
  //     backFallback: '/marketplace/browse',
  //     showBack: true,
  //   };
  // }
  if (pathname.startsWith('/marketplace/browse/resale')) {
    return {
      ...base,
      title: '',
    subtitle: null,
      backFallback: '/marketplace/browse',
      showBack: false,
    };
  }

  if (pathname.startsWith('/marketplace/browse/memories')) {
    return {
      ...base,
      title: '',
    subtitle: null,
      backFallback: '/marketplace/browse',
      showBack: false,
    };
  }

  if (pathname === '/marketplace/my-listings') {
    return {
      ...base,
      title: '',
      subtitle: null,
    };
  }

  if (pathname.startsWith('/marketplace/my-listings/event/')) {
    return {
      ...base,
      title: '',
      subtitle: null,
      backFallback: '/marketplace/my-listings',
      showBack: true,
    };
  }

  if (pathname === '/marketplace/sell') {
    return {
      ...base,
      title: '',
      subtitle: null,
    };
  }

  // if (pathname === '/marketplace/sell/timeline') {
  //   return {
  //     ...base,
  //     title: 'Sell tickets · Timeline',
  //     subtitle: 'Classic upcoming vs past picker',
  //     backFallback: '/marketplace/sell',
  //     showBack: true,
  //   };
  // }
if (pathname.startsWith('/marketplace/sell/event/')) {
  return {
    ...base,
    title: '',
    subtitle: null,
    backFallback: '/marketplace/sell',
    showBack: false,
  };
}
  if (pathname === '/marketplace/sell/upcoming') {
    return {
      ...base,
      title: 'Sell tickets · Upcoming',
      subtitle: 'Active and upcoming events',
      backFallback: '/marketplace/sell',
      showBack: true,
    };
  }

  if (pathname === '/marketplace/sell/past') {
    return {
      ...base,
      title: 'Sell tickets · Past',
      subtitle: 'Archive event inventory',
      backFallback: '/marketplace/sell',
      showBack: true,
    };
  }

  if (pathname.startsWith('/marketplace/sell/event/')) {
    return {
      ...base,
      title: 'Sell tickets',
      subtitle: 'Event-scoped listing',
      backFallback: '/marketplace/sell',
      showBack: true,
    };
  }

  if (pathname === '/marketplace/events') {
    return {
      ...base,
      title: '',
      subtitle: null,
    };
  }

  if (pathname === '/marketplace/events/timeline') {
    return {
      ...base,
      title: 'Discover events · Timeline',
      subtitle: 'Choose upcoming or past listings',
      backFallback: '/marketplace/events',
      showBack: true,
    };
  }

  if (pathname === '/marketplace/events/upcoming') {
    return {
      ...base,
      title: 'Discover events · Upcoming',
      subtitle: 'Ongoing and future drops',
      backFallback: '/marketplace/events',
      showBack: true,
    };
  }

  if (pathname === '/marketplace/events/past') {
    return {
      ...base,
      title: 'Discover events · Past',
      subtitle: 'Archive and memory events',
      backFallback: '/marketplace/events',
      showBack: true,
    };
  }

  if (/^\/marketplace\/event\/[^/]+$/.test(pathname)) {
    return {
      ...base,
      title: 'Event',
      subtitle: 'Details and marketplace links',
      backFallback: '/marketplace/events',
      showBack: true,
    };
  }

  if (pathname === '/marketplace/activity') {
    return {
      ...base,
      title: 'Marketplace Feed',
      subtitle: 'Live marketplace activity across official inventory and community resale.',
    };
  }

  return base;
}
