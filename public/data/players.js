(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.IPL_PLAYERS = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  // basePrice is stored in Lakhs (100 = ₹1.00 Cr, 200 = ₹2.00 Cr) for exact integer math.
  const PLAYERS = [
    // ================= MARQUEE (10) =================
    {
      id: 'p001', name: 'Virat Kohli', photo: 'assets/players/default.svg',
      role: 'Opener', nationality: 'India', rating: 96, basePrice: 200,
      category: 'Marquee', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Medium',
      specialty: 'Chase Master & Anchor'
    },
    {
      id: 'p002', name: 'Jasprit Bumrah', photo: 'assets/players/default.svg',
      role: 'Death Bowler', nationality: 'India', rating: 97, basePrice: 200,
      category: 'Marquee', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: 'Pinpoint Yorkers & Death Specialist'
    },
    {
      id: 'p003', name: 'Rohit Sharma', photo: 'assets/players/default.svg',
      role: 'Opener', nationality: 'India', rating: 94, basePrice: 200,
      category: 'Marquee', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Powerplay Six-Hitter & Captaincy'
    },
    {
      id: 'p004', name: 'Rashid Khan', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'Afghanistan', rating: 95, basePrice: 200,
      category: 'Marquee', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Mystery Googly & Lower-Order Hitter'
    },
    {
      id: 'p005', name: 'Hardik Pandya', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'India', rating: 93, basePrice: 200,
      category: 'Marquee', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast-Medium',
      specialty: 'Explosive Finisher & Seam Option'
    },
    {
      id: 'p006', name: 'Jos Buttler', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'England', rating: 94, basePrice: 200,
      category: 'Marquee', battingStyle: 'Right-Hand Bat', bowlingStyle: 'N/A',
      specialty: '360° Powerplay Destroyer'
    },
    {
      id: 'p007', name: 'Pat Cummins', photo: 'assets/players/default.svg',
      role: 'Fast Bowler', nationality: 'Australia', rating: 93, basePrice: 200,
      category: 'Marquee', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: 'Hit-the-Deck Pace & Leadership'
    },
    {
      id: 'p008', name: 'Suryakumar Yadav', photo: 'assets/players/default.svg',
      role: 'Middle Order', nationality: 'India', rating: 95, basePrice: 200,
      category: 'Marquee', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: '360° Strike Rotation & Sweeps'
    },
    {
      id: 'p009', name: 'Rishabh Pant', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'India', rating: 93, basePrice: 200,
      category: 'Marquee', battingStyle: 'Left-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Fearless Counter-Attacking Keeper'
    },
    {
      id: 'p010', name: 'Mitchell Starc', photo: 'assets/players/default.svg',
      role: 'Powerplay Bowler', nationality: 'Australia', rating: 92, basePrice: 200,
      category: 'Marquee', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Left-Arm Fast',
      specialty: '150kph Left-Arm Swing & Yorkers'
    },

    // ================= BATTERS (14) =================
    {
      id: 'p011', name: 'Shubman Gill', photo: 'assets/players/default.svg',
      role: 'Opener', nationality: 'India', rating: 92, basePrice: 150,
      category: 'Batters', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Elegant Timing & Big Hundreds'
    },
    {
      id: 'p012', name: 'Yashasvi Jaiswal', photo: 'assets/players/default.svg',
      role: 'Opener', nationality: 'India', rating: 91, basePrice: 150,
      category: 'Batters', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Left-Hand Powerplay Blitz'
    },
    {
      id: 'p013', name: 'Travis Head', photo: 'assets/players/default.svg',
      role: 'Opener', nationality: 'Australia', rating: 92, basePrice: 200,
      category: 'Batters', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Ultra-Aggressive Powerplay Strike Rate'
    },
    {
      id: 'p014', name: 'Shreyas Iyer', photo: 'assets/players/default.svg',
      role: 'Middle Order', nationality: 'India', rating: 90, basePrice: 150,
      category: 'Batters', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Spin Dominator & Captaincy'
    },
    {
      id: 'p015', name: 'Rinku Singh', photo: 'assets/players/default.svg',
      role: 'Finisher', nationality: 'India', rating: 89, basePrice: 100,
      category: 'Batters', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Ice-Cold Death Over Finisher'
    },
    {
      id: 'p016', name: 'Ruturaj Gaikwad', photo: 'assets/players/default.svg',
      role: 'Opener', nationality: 'India', rating: 90, basePrice: 150,
      category: 'Batters', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Consistent Anchor & Spin Player'
    },
    {
      id: 'p017', name: 'David Miller', photo: 'assets/players/default.svg',
      role: 'Finisher', nationality: 'South Africa', rating: 88, basePrice: 150,
      category: 'Batters', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Left-Hand Death Chaser'
    },
    {
      id: 'p018', name: 'Tilak Varma', photo: 'assets/players/default.svg',
      role: 'Middle Order', nationality: 'India', rating: 88, basePrice: 100,
      category: 'Batters', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Versatile Middle-Overs Stabilizer'
    },
    {
      id: 'p019', name: 'Shimron Hetmyer', photo: 'assets/players/default.svg',
      role: 'Finisher', nationality: 'West Indies', rating: 86, basePrice: 100,
      category: 'Batters', battingStyle: 'Left-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Power-Hitting Finisher'
    },
    {
      id: 'p020', name: 'Faf du Plessis', photo: 'assets/players/default.svg',
      role: 'Opener', nationality: 'South Africa', rating: 87, basePrice: 150,
      category: 'Batters', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Veteran Opener & Gun Fielder'
    },
    {
      id: 'p021', name: 'Sai Sudharsan', photo: 'assets/players/default.svg',
      role: 'Opener', nationality: 'India', rating: 87, basePrice: 75,
      category: 'Batters', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'High-Average Technical Opener'
    },
    {
      id: 'p022', name: 'Rajat Patidar', photo: 'assets/players/default.svg',
      role: 'Middle Order', nationality: 'India', rating: 86, basePrice: 75,
      category: 'Batters', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Relentless Six-Hitter vs Spin'
    },
    {
      id: 'p023', name: 'Tristan Stubbs', photo: 'assets/players/default.svg',
      role: 'Finisher', nationality: 'South Africa', rating: 87, basePrice: 100,
      category: 'Batters', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Dynamic Lower-Order Striker'
    },
    {
      id: 'p024', name: 'Tim David', photo: 'assets/players/default.svg',
      role: 'Finisher', nationality: 'Australia', rating: 85, basePrice: 100,
      category: 'Batters', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Long-Lever Boundary Hitter'
    },

    // ================= ALL-ROUNDERS (14) =================
    {
      id: 'p025', name: 'Andre Russell', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'West Indies', rating: 92, basePrice: 200,
      category: 'All-Rounders', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: '200+ Strike Rate & Death Bowling'
    },
    {
      id: 'p026', name: 'Sunil Narine', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'West Indies', rating: 92, basePrice: 200,
      category: 'All-Rounders', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Pinch-Hit Opener & Economical Mystery'
    },
    {
      id: 'p027', name: 'Ravindra Jadeja', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'India', rating: 91, basePrice: 200,
      category: 'All-Rounders', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Left-Arm Orthodox',
      specialty: '3-Dimensional Finisher & Elite Fielder'
    },
    {
      id: 'p028', name: 'Axar Patel', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'India', rating: 90, basePrice: 150,
      category: 'All-Rounders', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Left-Arm Orthodox',
      specialty: 'Middle-Overs Control & Spin Hitter'
    },
    {
      id: 'p029', name: 'Liam Livingstone', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'England', rating: 87, basePrice: 150,
      category: 'All-Rounders', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Dual-Spin Option & Monster Sixes'
    },
    {
      id: 'p030', name: 'Glenn Maxwell', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'Australia', rating: 88, basePrice: 150,
      category: 'All-Rounders', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Match-Winner & Powerplay Off-Spin'
    },
    {
      id: 'p031', name: 'Sam Curran', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'England', rating: 87, basePrice: 150,
      category: 'All-Rounders', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Left-Arm Medium-Fast',
      specialty: 'Left-Arm Cutters & Floater'
    },
    {
      id: 'p032', name: 'Marcus Stoinis', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'Australia', rating: 87, basePrice: 150,
      category: 'All-Rounders', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Medium',
      specialty: 'Power-Hitting All-Rounder'
    },
    {
      id: 'p033', name: 'Cameron Green', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'Australia', rating: 88, basePrice: 150,
      category: 'All-Rounders', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast-Medium',
      specialty: 'Top-Order Pace All-Rounder'
    },
    {
      id: 'p034', name: 'Shivam Dube', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'India', rating: 87, basePrice: 100,
      category: 'All-Rounders', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Medium',
      specialty: 'Premier Spin Enforcer'
    },
    {
      id: 'p035', name: 'Marco Jansen', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'South Africa', rating: 86, basePrice: 100,
      category: 'All-Rounders', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Left-Arm Fast',
      specialty: 'New-Ball Bounce & Lower-Order Power'
    },
    {
      id: 'p036', name: 'Venkatesh Iyer', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'India', rating: 86, basePrice: 100,
      category: 'All-Rounders', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Medium',
      specialty: 'Big-Match Middle-Order Leftie'
    },
    {
      id: 'p037', name: 'Washington Sundar', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'India', rating: 84, basePrice: 75,
      category: 'All-Rounders', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Powerplay Off-Spinner & Utility Bat'
    },
    {
      id: 'p038', name: 'Krunal Pandya', photo: 'assets/players/default.svg',
      role: 'All-Rounder', nationality: 'India', rating: 84, basePrice: 75,
      category: 'All-Rounders', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Left-Arm Orthodox',
      specialty: 'Darting Left-Arm Spin & Tactical Bat'
    },

    // ================= WICKETKEEPERS (10) =================
    {
      id: 'p039', name: 'KL Rahul', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'India', rating: 91, basePrice: 200,
      category: 'Wicketkeepers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Classical Accumulator & Keeper'
    },
    {
      id: 'p040', name: 'Sanju Samson', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'India', rating: 90, basePrice: 150,
      category: 'Wicketkeepers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Six-Hitting Top-Order Keeper'
    },
    {
      id: 'p041', name: 'Nicholas Pooran', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'West Indies', rating: 92, basePrice: 200,
      category: 'Wicketkeepers', battingStyle: 'Left-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Brutal Left-Hand Six-Hitter'
    },
    {
      id: 'p042', name: 'Heinrich Klaasen', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'South Africa', rating: 93, basePrice: 200,
      category: 'Wicketkeepers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Most Destructive Spin Hitter'
    },
    {
      id: 'p043', name: 'Ishan Kishan', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'India', rating: 87, basePrice: 150,
      category: 'Wicketkeepers', battingStyle: 'Left-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Dynamic Left-Hand Keeper-Opener'
    },
    {
      id: 'p044', name: 'Phil Salt', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'England', rating: 88, basePrice: 150,
      category: 'Wicketkeepers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Explosive Powerplay Striker'
    },
    {
      id: 'p045', name: 'Quinton de Kock', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'South Africa', rating: 88, basePrice: 150,
      category: 'Wicketkeepers', battingStyle: 'Left-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Experienced Left-Hand Keeper-Opener'
    },
    {
      id: 'p046', name: 'Jitesh Sharma', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'India', rating: 83, basePrice: 75,
      category: 'Wicketkeepers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Lower-Order Keeper-Finisher'
    },
    {
      id: 'p047', name: 'Dhruv Jurel', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'India', rating: 83, basePrice: 75,
      category: 'Wicketkeepers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Composed Finisher & Sharp Gloves'
    },
    {
      id: 'p048', name: 'Rahmanullah Gurbaz', photo: 'assets/players/default.svg',
      role: 'Wicketkeeper', nationality: 'Afghanistan', rating: 84, basePrice: 75,
      category: 'Wicketkeepers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'N/A',
      specialty: 'Fearless Powerplay Keeper'
    },

    // ================= FAST BOWLERS (14) =================
    {
      id: 'p049', name: 'Mohammed Shami', photo: 'assets/players/default.svg',
      role: 'Powerplay Bowler', nationality: 'India', rating: 91, basePrice: 200,
      category: 'Fast Bowlers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: 'Upright Seam & Powerplay Wickets'
    },
    {
      id: 'p050', name: 'Arshdeep Singh', photo: 'assets/players/default.svg',
      role: 'Death Bowler', nationality: 'India', rating: 90, basePrice: 150,
      category: 'Fast Bowlers', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Left-Arm Fast-Medium',
      specialty: 'Left-Arm Swing & Death Yorkers'
    },
    {
      id: 'p051', name: 'Trent Boult', photo: 'assets/players/default.svg',
      role: 'Powerplay Bowler', nationality: 'New Zealand', rating: 91, basePrice: 200,
      category: 'Fast Bowlers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Left-Arm Fast-Medium',
      specialty: 'First-Over Wicket Taker'
    },
    {
      id: 'p052', name: 'Kagiso Rabada', photo: 'assets/players/default.svg',
      role: 'Fast Bowler', nationality: 'South Africa', rating: 90, basePrice: 200,
      category: 'Fast Bowlers', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: 'Express Pace & Strike Bowler'
    },
    {
      id: 'p053', name: 'Mohammed Siraj', photo: 'assets/players/default.svg',
      role: 'Powerplay Bowler', nationality: 'India', rating: 88, basePrice: 150,
      category: 'Fast Bowlers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: 'New-Ball Movement & Aggression'
    },
    {
      id: 'p054', name: 'Matheesha Pathirana', photo: 'assets/players/default.svg',
      role: 'Death Bowler', nationality: 'Sri Lanka', rating: 89, basePrice: 150,
      category: 'Fast Bowlers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: 'Slingy Action & Unplayable Yorkers'
    },
    {
      id: 'p055', name: 'Josh Hazlewood', photo: 'assets/players/default.svg',
      role: 'Fast Bowler', nationality: 'Australia', rating: 89, basePrice: 150,
      category: 'Fast Bowlers', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Right-Arm Fast-Medium',
      specialty: 'Relentless Hard-Length Accuracy'
    },
    {
      id: 'p056', name: 'Jofra Archer', photo: 'assets/players/default.svg',
      role: 'Fast Bowler', nationality: 'England', rating: 88, basePrice: 150,
      category: 'Fast Bowlers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: '150kph Bouncers & Death Pace'
    },
    {
      id: 'p057', name: 'Bhuvneshwar Kumar', photo: 'assets/players/default.svg',
      role: 'Powerplay Bowler', nationality: 'India', rating: 85, basePrice: 100,
      category: 'Fast Bowlers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Medium-Fast',
      specialty: 'Two-Way Swing & Knuckleball'
    },
    {
      id: 'p058', name: 'T Natarajan', photo: 'assets/players/default.svg',
      role: 'Death Bowler', nationality: 'India', rating: 86, basePrice: 100,
      category: 'Fast Bowlers', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Left-Arm Medium-Fast',
      specialty: 'Left-Arm Yorker Machine'
    },
    {
      id: 'p059', name: 'Harshal Patel', photo: 'assets/players/default.svg',
      role: 'Death Bowler', nationality: 'India', rating: 85, basePrice: 100,
      category: 'Fast Bowlers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Medium-Fast',
      specialty: 'Deceptive Slower Balls & Dippers'
    },
    {
      id: 'p060', name: 'Avesh Khan', photo: 'assets/players/default.svg',
      role: 'Fast Bowler', nationality: 'India', rating: 84, basePrice: 75,
      category: 'Fast Bowlers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast-Medium',
      specialty: 'Middle & Death Overs Pace'
    },
    {
      id: 'p061', name: 'Prasidh Krishna', photo: 'assets/players/default.svg',
      role: 'Fast Bowler', nationality: 'India', rating: 85, basePrice: 100,
      category: 'Fast Bowlers', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: 'High-Release Hit-the-Deck Bounce'
    },
    {
      id: 'p062', name: 'Mustafizur Rahman', photo: 'assets/players/default.svg',
      role: 'Death Bowler', nationality: 'Bangladesh', rating: 84, basePrice: 100,
      category: 'Fast Bowlers', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Left-Arm Fast-Medium',
      specialty: 'Off-Cutters on Slow Decks'
    },

    // ================= SPINNERS (10) =================
    {
      id: 'p063', name: 'Kuldeep Yadav', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'India', rating: 91, basePrice: 150,
      category: 'Spinners', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Left-Arm Wrist-Spin',
      specialty: 'Attacking Left-Arm Wrist Spinner'
    },
    {
      id: 'p064', name: 'Yuzvendra Chahal', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'India', rating: 90, basePrice: 150,
      category: 'Spinners', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'IPL All-Time Leading Wicket-Taker'
    },
    {
      id: 'p065', name: 'Varun Chakaravarthy', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'India', rating: 90, basePrice: 150,
      category: 'Spinners', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Carrom Ball & Mystery Variations'
    },
    {
      id: 'p066', name: 'Ravi Bishnoi', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'India', rating: 87, basePrice: 100,
      category: 'Spinners', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Quick Skiddy Googly Specialist'
    },
    {
      id: 'p067', name: 'Wanindu Hasaranga', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'Sri Lanka', rating: 87, basePrice: 150,
      category: 'Spinners', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Wicket-Taking Leggie & Pinch Hitter'
    },
    {
      id: 'p068', name: 'Noor Ahmad', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'Afghanistan', rating: 86, basePrice: 100,
      category: 'Spinners', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Left-Arm Wrist-Spin',
      specialty: 'High-Pace Left-Arm Chinaman'
    },
    {
      id: 'p069', name: 'Ravichandran Ashwin', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'India', rating: 86, basePrice: 100,
      category: 'Spinners', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Tactical Mastermind & Carrom Ball'
    },
    {
      id: 'p070', name: 'Adam Zampa', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'Australia', rating: 86, basePrice: 100,
      category: 'Spinners', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Middle-Overs Leg-Spin Strike'
    },
    {
      id: 'p071', name: 'Maheesh Theekshana', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'Sri Lanka', rating: 84, basePrice: 75,
      category: 'Spinners', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Offbreak',
      specialty: 'Powerplay Mystery Spinner'
    },
    {
      id: 'p072', name: 'Rahul Chahar', photo: 'assets/players/default.svg',
      role: 'Spinner', nationality: 'India', rating: 82, basePrice: 50,
      category: 'Spinners', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Sharp Turn & Bounce Leggie'
    },

    // ================= EMERGING (8) =================
    {
      id: 'p073', name: 'Nitish Kumar Reddy', photo: 'assets/players/default.svg',
      role: 'Emerging', nationality: 'India', rating: 84, basePrice: 50,
      category: 'Emerging', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Medium-Fast',
      specialty: 'Rising Pace-Bowling All-Rounder'
    },
    {
      id: 'p074', name: 'Abhishek Sharma', photo: 'assets/players/default.svg',
      role: 'Emerging', nationality: 'India', rating: 87, basePrice: 75,
      category: 'Emerging', battingStyle: 'Left-Hand Bat', bowlingStyle: 'Left-Arm Orthodox',
      specialty: 'Fearless 200+ SR Left-Hand Opener'
    },
    {
      id: 'p075', name: 'Mayank Yadav', photo: 'assets/players/default.svg',
      role: 'Emerging', nationality: 'India', rating: 85, basePrice: 50,
      category: 'Emerging', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: '155kph Express Thunderbolts'
    },
    {
      id: 'p076', name: 'Harshit Rana', photo: 'assets/players/default.svg',
      role: 'Emerging', nationality: 'India', rating: 84, basePrice: 50,
      category: 'Emerging', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Fast',
      specialty: 'Heavy Ball & Death Variations'
    },
    {
      id: 'p077', name: 'Riyan Parag', photo: 'assets/players/default.svg',
      role: 'Emerging', nationality: 'India', rating: 85, basePrice: 75,
      category: 'Emerging', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Dynamic #4 Batter & Handy Spin'
    },
    {
      id: 'p078', name: 'Angkrish Raghuvanshi', photo: 'assets/players/default.svg',
      role: 'Emerging', nationality: 'India', rating: 79, basePrice: 30,
      category: 'Emerging', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Left-Arm Orthodox',
      specialty: 'Clean-Striking Young Top-Order Bat'
    },
    {
      id: 'p079', name: 'Suyash Sharma', photo: 'assets/players/default.svg',
      role: 'Emerging', nationality: 'India', rating: 79, basePrice: 30,
      category: 'Emerging', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Legbreak',
      specialty: 'Skiddy Uncapped Leg-Spinner'
    },
    {
      id: 'p080', name: 'Shashank Singh', photo: 'assets/players/default.svg',
      role: 'Emerging', nationality: 'India', rating: 83, basePrice: 50,
      category: 'Emerging', battingStyle: 'Right-Hand Bat', bowlingStyle: 'Right-Arm Medium',
      specialty: 'Calm Under-Pressure Finisher'
    }
  ];

  return PLAYERS;
}));
