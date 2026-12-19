// Tamil Nadu Markets Configuration (PRD Revision 0.2: Tamil Nadu Only)
// Covers major fishing harbours and coastal markets across Tamil Nadu
const PRICE_MARKETS = [
  { state: 'Tamil Nadu', market: 'Chennai (Kasimedu)', confirmed: false },
  { state: 'Tamil Nadu', market: 'Chennai (Chintadripet)', confirmed: false },
  { state: 'Tamil Nadu', market: 'Tiruvallur (Ennore)', confirmed: false },
  { state: 'Tamil Nadu', market: 'Chengalpattu (Kovalam)', confirmed: false },
  { state: 'Tamil Nadu', market: 'Cuddalore Harbour', confirmed: false },
  { state: 'Tamil Nadu', market: 'Nagapattinam', confirmed: false },
  { state: 'Tamil Nadu', market: 'Mayiladuthurai (Poompuhar)', confirmed: false },
  { state: 'Tamil Nadu', market: 'Pudukkottai (Kottaipattinam)', confirmed: false },
  { state: 'Tamil Nadu', market: 'Ramanathapuram (Rameswaram)', confirmed: false },
  { state: 'Tamil Nadu', market: 'Ramanathapuram (Mandapam)', confirmed: false },
  { state: 'Tamil Nadu', market: 'Thoothukudi', confirmed: false },
  { state: 'Tamil Nadu', market: 'Tirunelveli (Uvari)', confirmed: false },
  { state: 'Tamil Nadu', market: 'Kanyakumari (Chinnamuttom)', confirmed: false },
  { state: 'Tamil Nadu', market: 'Kanyakumari (Colachel)', confirmed: false },
];

// Section 6 Compliance Gate: scraper remains disabled until enabled via env or compliance confirmation
const FMPIS_COMPLIANCE = {
  facultyApproved: process.env.FMPIS_FACULTY_APPROVED === 'true',
  robotsChecked: process.env.FMPIS_ROBOTS_CHECKED === 'true',
  termsChecked: process.env.FMPIS_TERMS_CHECKED === 'true',
  requestMethodRecorded: process.env.FMPIS_REQUEST_RECORDED === 'true',
  contactEmail: process.env.FMPIS_CONTACT_EMAIL || 'oceanconnect-student-project@example.edu',
  scraperEnabled: process.env.FMPIS_SCRAPER_ENABLED === 'true',
  baseUrl: 'https://fmpisnfdb.in/prices',
};

module.exports = { PRICE_MARKETS, FMPIS_COMPLIANCE };
