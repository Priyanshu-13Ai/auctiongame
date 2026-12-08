(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.IPL_TEAMS = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  return [
    {
      id: 'MI',
      name: 'Mumbai Indians',
      shortName: 'MI',
      logo: 'assets/teams/mi.svg',
      color: '#004BA0',
      accent: '#D1AB3E'
    },
    {
      id: 'CSK',
      name: 'Chennai Super Kings',
      shortName: 'CSK',
      logo: 'assets/teams/csk.svg',
      color: '#F9CD05',
      accent: '#0081E9'
    },
    {
      id: 'RCB',
      name: 'Royal Challengers Bengaluru',
      shortName: 'RCB',
      logo: 'assets/teams/rcb.svg',
      color: '#EC1C24',
      accent: '#D4AF37'
    },
    {
      id: 'KKR',
      name: 'Kolkata Knight Riders',
      shortName: 'KKR',
      logo: 'assets/teams/kkr.svg',
      color: '#3A225D',
      accent: '#B3A123'
    },
    {
      id: 'SRH',
      name: 'Sunrisers Hyderabad',
      shortName: 'SRH',
      logo: 'assets/teams/srh.svg',
      color: '#F26522',
      accent: '#1A1A1A'
    },
    {
      id: 'RR',
      name: 'Rajasthan Royals',
      shortName: 'RR',
      logo: 'assets/teams/rr.svg',
      color: '#EA1A85',
      accent: '#004BA0'
    },
    {
      id: 'DC',
      name: 'Delhi Capitals',
      shortName: 'DC',
      logo: 'assets/teams/dc.svg',
      color: '#0078BC',
      accent: '#EF1B23'
    },
    {
      id: 'PBKS',
      name: 'Punjab Kings',
      shortName: 'PBKS',
      logo: 'assets/teams/pbks.svg',
      color: '#ED1B24',
      accent: '#C0C0C0'
    },
    {
      id: 'GT',
      name: 'Gujarat Titans',
      shortName: 'GT',
      logo: 'assets/teams/gt.svg',
      color: '#1B2133',
      accent: '#B09457'
    },
    {
      id: 'LSG',
      name: 'Lucknow Super Giants',
      shortName: 'LSG',
      logo: 'assets/teams/lsg.svg',
      color: '#0057E2',
      accent: '#FF6B00'
    }
  ];
}));
