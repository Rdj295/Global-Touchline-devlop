import { FormationId, TacticalDrillFocusId, TeamInstructions } from '../types/game';

export type KnowledgeCategory =
  | 'STRUCTURES'
  | 'IN_POSSESSION'
  | 'OUT_OF_POSSESSION'
  | 'TRANSITIONS'
  | 'MODERN_CONCEPTS'
  | 'HISTORY_PROBLEM_SOLVING';

export interface TacticalDiagramNode {
  x: number; // 0..100 pitch width
  y: number; // 0..100 pitch length (0 = own goal, 100 = opponent goal)
  label: string;
  team: 'HOME' | 'AWAY';
  highlight?: boolean;
}

export interface TacticalDiagramArrow {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  kind: 'PASS' | 'RUN' | 'PRESS';
}

export interface TacticalDiagramZone {
  x: number;
  y: number;
  w: number;
  h: number;
  tone: 'EMERALD' | 'AMBER' | 'RED' | 'SKY';
  label?: string;
}

export interface TacticalKnowledgeTopic {
  id: string;
  category: KnowledgeCategory;
  titleId: string;
  titleEn: string;
  subtitleId: string;
  subtitleEn: string;
  explanationId: string;
  explanationEn: string;
  mechanismId: string;
  mechanismEn: string;
  exampleId: string;
  exampleEn: string;
  prosId: string[];
  prosEn: string[];
  consId: string[];
  consEn: string[];
  gameplayConnectionId: string;
  gameplayConnectionEn: string;
  recommendedFormation?: FormationId;
  applyInstructions?: Partial<TeamInstructions>;
  linkedDrill?: TacticalDrillFocusId;
  diagram: {
    nodes: TacticalDiagramNode[];
    arrows: TacticalDiagramArrow[];
    zones?: TacticalDiagramZone[];
  };
}

export const KNOWLEDGE_CATEGORIES: Array<{
  id: 'ALL' | KnowledgeCategory;
  labelId: string;
  labelEn: string;
}> = [
  { id: 'ALL', labelId: 'Semua Topik', labelEn: 'All Topics' },
  { id: 'STRUCTURES', labelId: 'Formasi & Sistem', labelEn: 'Formations & Systems' },
  { id: 'IN_POSSESSION', labelId: 'Fase Menyerang', labelEn: 'In Possession' },
  { id: 'OUT_OF_POSSESSION', labelId: 'Fase Bertahan', labelEn: 'Out of Possession' },
  { id: 'TRANSITIONS', labelId: 'Transisi & Bola Mati', labelEn: 'Transitions & Set Pieces' },
  { id: 'MODERN_CONCEPTS', labelId: 'Konsep Modern', labelEn: 'Modern Concepts' },
  { id: 'HISTORY_PROBLEM_SOLVING', labelId: 'Evolusi & Solusi', labelEn: 'History & Problem-Solving' },
];

export const TACTICAL_KNOWLEDGE_TOPICS: TacticalKnowledgeTopic[] = [
  {
    id: 'formations',
    category: 'STRUCTURES',
    titleId: 'Formasi (Formations)',
    titleEn: 'Formations',
    subtitleId: 'Kerangka awal pembagian ruang dan titik referensi 11 pemain',
    subtitleEn: 'Initial spatial framework and reference points for 11 players',
    explanationId:
      'Formasi bukan struktur kaku selama 90 menit, melainkan titik berangkat saat kick-off dan fase bertahan dasar. Bentuk di lapangan selalu berubah antara fase menguasai bola (build-up) dan fase bertahan.',
    explanationEn:
      'A formation is not a rigid 90-minute shape; it is a starting reference that morphs continuously between in-possession build-up, transitions, and out-of-possession defending.',
    mechanismId:
      'Setiap formasi menentukan jumlah pemain di tiap garis vertikal (bek, gelandang, penyerang) dan seberapa alami tim membentuk segitiga umpan di lima koridor lapangan.',
    mechanismEn:
      'Each formation defines player distribution across vertical lines and how naturally passing triangles emerge across the five vertical channels.',
    exampleId:
      '4-3-3 dasar sering berubah menjadi 3-2-5 saat menguasai bola (Inverted Full-Back merapat ke tengah) dan 4-5-1 saat bertahan rapat.',
    exampleEn:
      'A base 4-3-3 frequently morphs into a 3-2-5 in possession via an inverted full-back and settles into a 4-5-1 out of possession.',
    prosId: ['Memberi titik acuan kolektif bagi seluruh pemain', 'Memudahkan kontrol jarak antarlini'],
    prosEn: ['Establishes clear collective spatial references', 'Simplifies vertical and horizontal spacing'],
    consId: ['Terlalu terpaku pada formasi dasar membuat tim mudah dibaca lawan', 'Formasi tanpa kesesuaian peran tetap rapuh'],
    consEn: ['Rigid adherence makes patterns predictable', 'Formation alone fails without compatible player roles'],
    gameplayConnectionId:
      'Di Tactical Board, formasi dasar adalah titik awal — Anda dapat menggeser koordinat bebas di 4 fase permainan berbeda.',
    gameplayConnectionEn:
      'On the Tactical Board, base formations are starting points — drag players freely across all 4 tactical phases.',
    recommendedFormation: '4-3-3',
    linkedDrill: 'POSITIONAL_ROTATIONS',
    diagram: {
      nodes: [
        { x: 50, y: 10, label: 'GK', team: 'HOME' },
        { x: 16, y: 28, label: 'LB', team: 'HOME' },
        { x: 38, y: 24, label: 'CB', team: 'HOME' },
        { x: 62, y: 24, label: 'CB', team: 'HOME' },
        { x: 84, y: 28, label: 'RB', team: 'HOME' },
        { x: 50, y: 44, label: 'DM', team: 'HOME', highlight: true },
        { x: 30, y: 58, label: 'CM', team: 'HOME' },
        { x: 70, y: 58, label: 'CM', team: 'HOME' },
        { x: 18, y: 78, label: 'LW', team: 'HOME' },
        { x: 82, y: 78, label: 'RW', team: 'HOME' },
        { x: 50, y: 86, label: 'ST', team: 'HOME' },
      ],
      arrows: [
        { fromX: 38, fromY: 24, toX: 50, toY: 44, kind: 'PASS' },
        { fromX: 50, fromY: 44, toX: 70, toY: 58, kind: 'PASS' },
        { fromX: 70, fromY: 58, toX: 82, toY: 78, kind: 'PASS' },
      ],
    },
  },
  {
    id: 'tactical_systems',
    category: 'STRUCTURES',
    titleId: 'Sistem Taktik (Tactical Systems)',
    titleEn: 'Tactical Systems',
    subtitleId: 'Integrasi menyeluruh antara formasi, peran, prinsip, dan instruksi tim',
    subtitleEn: 'Cohesive integration of formation, roles, principles, and team instructions',
    explanationId:
      'Sistem taktik adalah keseluruhan ekosistem permainan: bagaimana tim membangun serangan, menekan saat kehilangan bola, menjaga rest-defense, dan mengeksekusi transisi.',
    explanationEn:
      'A tactical system unites structure, roles, pressing triggers, build-up lanes, rest-defense, and transition protocols into one coherent identity.',
    mechanismId:
      'Ketika seluruh komponen saling menguatkan (misal garis tinggi + counter-press + Sweeper Keeper), setiap pemain memahami kapan mendorong dan kapan menutup ruang.',
    mechanismEn:
      'When instructions reinforce each other (e.g., high line + counter-press + Sweeper Keeper), collective timing sharpens dramatically.',
    exampleId: 'Sistem 3-2-4-1 positional play dengan box midfield untuk mendominasi progresi tengah dan menekan balik dalam 5 detik.',
    exampleEn: 'A 3-2-4-1 positional play system using a box midfield to dominate central progression and counter-press immediately.',
    prosId: ['Identitas permainan konsisten melawan berbagai gaya lawan', 'Meningkatkan kohesi & familiarity jangka panjang'],
    prosEn: ['Consistent identity across match states', 'Builds compounding tactical familiarity and cohesion'],
    consId: ['Konflik instruksi dalam sistem menimbulkan celah besar', 'Butuh waktu adaptasi skuad & latihan terfokus'],
    consEn: ['Contradictory instructions expose severe gaps', 'Requires squad continuity and focused tactical training'],
    gameplayConnectionId:
      'Tactical Familiarity di game mengukur penguasaan 5 pilar sistem Anda dan langsung memengaruhi ketepatan eksekusi di Match Engine.',
    gameplayConnectionEn:
      'Tactical Familiarity tracks mastery across 5 system pillars and directly scales execution precision in the Match Engine.',
    recommendedFormation: '3-2-4-1',
    linkedDrill: 'POSITIONAL_ROTATIONS',
    diagram: {
      zones: [{ x: 30, y: 38, w: 40, h: 32, tone: 'EMERALD', label: 'Box Midfield' }],
      nodes: [
        { x: 24, y: 24, label: 'CB', team: 'HOME' },
        { x: 50, y: 22, label: 'CB', team: 'HOME' },
        { x: 76, y: 24, label: 'CB', team: 'HOME' },
        { x: 38, y: 44, label: 'DM', team: 'HOME', highlight: true },
        { x: 62, y: 44, label: 'DM', team: 'HOME', highlight: true },
        { x: 38, y: 64, label: 'AM', team: 'HOME', highlight: true },
        { x: 62, y: 64, label: 'AM', team: 'HOME', highlight: true },
        { x: 12, y: 66, label: 'LW', team: 'HOME' },
        { x: 88, y: 66, label: 'RW', team: 'HOME' },
        { x: 50, y: 86, label: 'ST', team: 'HOME' },
      ],
      arrows: [
        { fromX: 50, fromY: 22, toX: 38, toY: 44, kind: 'PASS' },
        { fromX: 38, fromY: 44, toX: 62, toY: 64, kind: 'PASS' },
        { fromX: 62, fromY: 64, toX: 50, toY: 86, kind: 'PASS' },
      ],
    },
  },
  {
    id: 'tactical_roles',
    category: 'STRUCTURES',
    titleId: 'Peran Pemain (Tactical Roles)',
    titleEn: 'Tactical Roles',
    subtitleId: 'Fungsi spesifik, pola pergerakan, dan tanggung jawab individu dalam struktur tim',
    subtitleEn: 'Specific movement patterns, responsibilities, and risk profiles inside the system',
    explanationId:
      'Dua pemain di posisi sama dapat mengubah bentuk tim secara total melalui peran yang berbeda — misalnya Full-Back defensif dibanding Inverted Wing-Back.',
    explanationEn:
      'Two players in the same nominal position can transform a team shape completely through distinct roles — e.g., a defensive Full-Back vs. an Inverted Wing-Back.',
    mechanismId:
      'Setiap peran menuntut kombinasi atribut kunci, beban stamina, dan familiaritas. Memaksa pemain di peran yang tidak cocok menurunkan kualitas keputusan dan memicu kesalahan.',
    mechanismEn:
      'Each role requires specific key attributes, stamina load, and familiarity. Poor role-player alignment triggers mispositioned runs and turnovers.',
    exampleId: 'Menggunakan False Nine menarik bek tengah lawan keluar sehingga Inside Forward dapat menusuk ruang kosong ke gawang.',
    exampleEn: 'Pairing a False Nine who drops deep with two aggressive Inside Forwards attacking the vacated center-back lane.',
    prosId: ['Memaksimalkan keunggulan unik tiap pemain', 'Menciptakan asimetri yang sulit dikawal lawan'],
    prosEn: ['Maximizes unique player strengths', 'Creates tactical asymmetries difficult to mark'],
    consId: ['Mismatch peran-atribut menurunkan efektivitas match engine', 'Peran eksplosif menguras stamina jauh lebih cepat'],
    consEn: ['Attribute mismatches penalize match effectiveness', 'High-intensity roles drain stamina quickly'],
    gameplayConnectionId:
      'Gunakan tab Player Roles untuk memantau skor kecocokan nyata, risiko, dan melatih transisi peran lewat Tactical Training.',
    gameplayConnectionEn:
      'Inspect real suitability scores, risks, and role-transition training in the Player Roles and Tactical Training tabs.',
    linkedDrill: 'ROLE_SPECIALIZATION',
    diagram: {
      nodes: [
        { x: 50, y: 78, label: 'F9', team: 'HOME', highlight: true },
        { x: 18, y: 70, label: 'IF', team: 'HOME', highlight: true },
        { x: 82, y: 70, label: 'IF', team: 'HOME', highlight: true },
        { x: 40, y: 80, label: 'CB', team: 'AWAY' },
        { x: 60, y: 80, label: 'CB', team: 'AWAY' },
      ],
      arrows: [
        { fromX: 50, fromY: 78, toX: 50, toY: 60, kind: 'RUN' },
        { fromX: 18, fromY: 70, toX: 42, toY: 88, kind: 'RUN' },
        { fromX: 82, fromY: 70, toX: 58, toY: 88, kind: 'RUN' },
      ],
    },
  },
  {
    id: 'tactical_principles',
    category: 'STRUCTURES',
    titleId: 'Prinsip Taktik (Tactical Principles)',
    titleEn: 'Tactical Principles',
    subtitleId: 'Aturan main bersama: lebar, kedalaman, kepadatan, keseimbangan, dan dukungan',
    subtitleEn: 'Shared game laws: width, depth, compactness, balance, and passing support',
    explanationId:
      'Prinsip taktik adalah fondasi universal pengambilan keputusan di lapangan: memperlebar lapangan saat menyerang, mempersempit ruang saat bertahan, dan selalu menjaga jarak dukungan umpan.',
    explanationEn:
      'Tactical principles govern every phase: stretch pitch width and depth in possession, compress space out of possession, and maintain constant support angles.',
    mechanismId:
      'Saat menguasai bola, tim menempati lima koridor agar lawan teregang. Begitu kehilangan bola, seluruh lini merapat (compactness) menutup koridor tengah.',
    mechanismEn:
      'In possession, occupy all five channels to stretch markers; upon losing the ball, collapse horizontally and vertically to seal central lanes.',
    exampleId: 'Kombinasi Width: Wide saat menyerang + Defensive Compactness: Compact saat bertahan memberi kontras ruang maksimal.',
    exampleEn: 'Combining Wide attacking width with Compact defensive spacing maximizes pitch elasticity.',
    prosId: ['Berlaku di segala formasi', 'Mengurangi kebingungan pemain saat situasi tak terduga'],
    prosEn: ['Applies across every formation', 'Reduces player hesitation in chaotic match moments'],
    consId: ['Membutuhkan kecerdasan taktik (decisions & positioning) agar transisi lebar-ke-sempit mulus'],
    consEn: ['Requires solid decisions and positioning to switch swiftly from wide to compact'],
    gameplayConnectionId:
      'Analisis bentuk pada Tactical Board mengevaluasi koridor lebar, poros tengah, rest-defense, dan kerapatan vertikal secara real-time.',
    gameplayConnectionEn:
      'The Tactical Board shape analyzer evaluates 5-corridor width, central pivot, rest-defense, and vertical compactness live.',
    applyInstructions: { width: 'Wide', defensiveCompactness: 'Compact' },
    linkedDrill: 'POSITIONAL_ROTATIONS',
    diagram: {
      zones: [
        { x: 5, y: 55, w: 18, h: 35, tone: 'SKY', label: 'Width' },
        { x: 77, y: 55, w: 18, h: 35, tone: 'SKY', label: 'Width' },
        { x: 32, y: 34, w: 36, h: 24, tone: 'EMERALD', label: 'Compact Core' },
      ],
      nodes: [
        { x: 14, y: 72, label: 'LW', team: 'HOME' },
        { x: 86, y: 72, label: 'RW', team: 'HOME' },
        { x: 40, y: 46, label: 'CM', team: 'HOME', highlight: true },
        { x: 60, y: 46, label: 'CM', team: 'HOME', highlight: true },
        { x: 50, y: 84, label: 'ST', team: 'HOME' },
      ],
      arrows: [
        { fromX: 40, fromY: 46, toX: 14, toY: 72, kind: 'PASS' },
        { fromX: 60, fromY: 46, toX: 86, toY: 72, kind: 'PASS' },
      ],
    },
  },
  {
    id: 'build_up',
    category: 'IN_POSSESSION',
    titleId: 'Build-Up dari Belakang (Build-Up)',
    titleEn: 'Build-Up Play',
    subtitleId: 'Progresi bola terstruktur dari kiper & lini belakang melewati garis tekan pertama',
    subtitleEn: 'Structured ball progression from goalkeeper and defenders past the first press',
    explanationId:
      'Build-up bertujuan memancing blok tekan lawan naik lalu melepaskan umpan progresif ke pemain bebas di belakang garis tekan pertama.',
    explanationEn:
      'Build-up lures the opposition front press forward to open space behind them for progressive passes into free midfielders.',
    mechanismId:
      'Gunakan struktur 3+2 (BackThree) atau 2+2 (BackTwoPivot) untuk menciptakan keunggulan jumlah (+1) atas striker pressing lawan.',
    mechanismEn:
      'Use a 3+2 (Back Three) or 2+2 (Back Two + Pivot) base to guarantee a +1 numerical overload against the opponent front press.',
    exampleId: 'Half-Back turun di antara 2 CB membentuk 3-2 sementara kiper menjadi opsi umpan balik bebas tekanan.',
    exampleEn: 'A Half-Back drops between two CBs to form a 3-2 base while a Sweeper Keeper provides a calm recycling outlet.',
    prosId: ['Kontrol penguasaan bola & ritme tinggi', 'Memecah pressing lawan meninggalkan ruang luas di depan'],
    prosEn: ['High possession and tempo control', 'Breaking the first press opens huge space ahead'],
    consId: ['Turnover di sepertiga sendiri langsung menghasilkan peluang emas bagi lawan'],
    consEn: ['Turnovers in the defensive third immediately concede high-xG chances'],
    gameplayConnectionId:
      'Atur Build-Up Structure (BackTwoPivot / BackThree / DirectSkip) dan GK Distribution pada Tactical Instructions; cek metrik Low Turnovers di Match Analysis.',
    gameplayConnectionEn:
      'Configure Build-Up Structure and GK Distribution in Tactical Instructions, and audit Low Turnovers in Match Analysis.',
    applyInstructions: { playOutFromBack: true, buildUpStructure: 'BackThree', gkDistribution: 'ShortToDefenders' },
    linkedDrill: 'BUILD_UP_PROGRESSION',
    diagram: {
      zones: [{ x: 18, y: 14, w: 64, h: 24, tone: 'EMERALD', label: '3+1 Build-Up' }],
      nodes: [
        { x: 50, y: 8, label: 'SK', team: 'HOME', highlight: true },
        { x: 24, y: 24, label: 'CB', team: 'HOME' },
        { x: 50, y: 22, label: 'HB', team: 'HOME', highlight: true },
        { x: 76, y: 24, label: 'CB', team: 'HOME' },
        { x: 40, y: 42, label: 'DM', team: 'HOME' },
        { x: 60, y: 42, label: 'CM', team: 'HOME' },
        { x: 38, y: 32, label: 'ST', team: 'AWAY' },
        { x: 62, y: 32, label: 'ST', team: 'AWAY' },
      ],
      arrows: [
        { fromX: 50, fromY: 8, toX: 76, toY: 24, kind: 'PASS' },
        { fromX: 76, fromY: 24, toX: 60, toY: 42, kind: 'PASS' },
      ],
    },
  },
  {
    id: 'pressing',
    category: 'OUT_OF_POSSESSION',
    titleId: 'Pressing Terstruktur (Pressing)',
    titleEn: 'Structured Pressing',
    subtitleId: 'Tekanan kolektif terkoordinasi dengan pemicu (trigger) yang jelas',
    subtitleEn: 'Coordinated collective pressure activated by explicit pressing triggers',
    explanationId:
      'Pressing efektif bukan berlari acak mengejar bola, melainkan 1–2 pemain menekan pembawa bola sambil rekan lain menutup garis umpan (cover shadow) menuju zona jebakan.',
    explanationEn:
      'Effective pressing is never chaotic chasing; 1–2 pressers engage the ball carrier while teammates seal passing lanes with cover shadows.',
    mechanismId:
      'Pressing Trigger menentukan momen loncatan tekanan: saat umpan ke bek sayap di garis tepi, saat bek tengah menerima umpan lemah, atau saat gelandang membelakangi gawang.',
    mechanismEn:
      'Pressing Triggers define the jump cue: passes to touchline full-backs, awkward center-back touches, or midfielders receiving back-to-goal.',
    exampleId: 'Memaksa lawan ke garis tepi (TouchlineTrap) lalu mengurung bek sayap dengan winger + gelandang sisi.',
    exampleEn: 'Funneling play onto the touchline (TouchlineTrap) and trapping the full-back with winger + near-side midfielder.',
    prosId: ['Merebut bola dekat gawang lawan (High Turnovers)', 'Menurunkan PPDA dan memutus ritme build-up lawan'],
    prosEn: ['Wins High Turnovers close to goal', 'Lowers PPDA and disrupts opponent build-up'],
    consId: ['Jika pressing gagal terkoordinasi, celah besar terbuka di belakang garis tengah', 'Kuras stamina tinggi'],
    consEn: ['Uncoordinated pressing exposes huge central gaps', 'High physical fatigue cost'],
    gameplayConnectionId:
      'Atur Pressing Intensity + Pressing Trigger + Line of Engagement; ukur efektivitasnya lewat PPDA & Pressing Efficiency di Match Analysis.',
    gameplayConnectionEn:
      'Configure Pressing Intensity, Pressing Trigger, and Line of Engagement; audit PPDA and Pressing Efficiency in Match Analysis.',
    applyInstructions: { pressing: 'High', pressingTrigger: 'TouchlineTrap', lineOfEngagement: 'High' },
    linkedDrill: 'HIGH_PRESS_TRAPS',
    diagram: {
      zones: [{ x: 74, y: 54, w: 22, h: 24, tone: 'AMBER', label: 'Press Trap' }],
      nodes: [
        { x: 85, y: 66, label: 'FB', team: 'AWAY' },
        { x: 64, y: 74, label: 'CB', team: 'AWAY' },
        { x: 78, y: 62, label: 'LW', team: 'HOME', highlight: true },
        { x: 68, y: 52, label: 'CM', team: 'HOME', highlight: true },
        { x: 56, y: 66, label: 'ST', team: 'HOME' },
      ],
      arrows: [
        { fromX: 78, fromY: 62, toX: 85, toY: 66, kind: 'PRESS' },
        { fromX: 68, fromY: 52, toX: 80, toY: 60, kind: 'PRESS' },
      ],
    },
  },
  {
    id: 'counterpressing',
    category: 'TRANSITIONS',
    titleId: 'Counterpressing (Gegenpressing)',
    titleEn: 'Counterpressing (Gegenpressing)',
    subtitleId: 'Merebut bola kembali dalam 5 detik pertama segera setelah kehilangan penguasaan',
    subtitleEn: 'Reclaiming possession within 5 seconds immediately after a turnover',
    explanationId:
      'Saat tim baru saja kehilangan bola, struktur bertahan lawan masih terbuka karena hendak bertransisi menyerang. Menekan langsung di sekitar bola menciptakan peluang serang paling mematikan.',
    explanationEn:
      'Immediately after a turnover, the opponent is still disorganized from defending. Swarming the ball instantaneously yields lethal high-value chances.',
    mechanismId:
      '2–3 pemain terdekat mengurung pembawa bola sementara lini belakang menahan garis tinggi untuk memotong bola sapuan.',
    mechanismEn:
      'The 2–3 nearest players converge on the ball while the rest-defense holds high to collect hurried clearances.',
    exampleId: 'Winger kehilangan bola di half-space, langsung dikepung Mezzala, Striker, dan Bek Sayap sebelum lawan sempat melihat ruang umpan.',
    exampleEn: 'A turnover in the half-space is immediately surrounded by the Mezzala, Striker, and Wing-Back before an outlet pass can be played.',
    prosId: ['Menghasilkan Transition xG tinggi tanpa perlu bangun serangan dari bawah', 'Mematikan serangan balik lawan sejak dini'],
    prosEn: ['Generates high Transition xG immediately', 'Kills opponent counter-attacks at the source'],
    consId: ['Jika lawan berhasil keluar dari kepungan pertama, lini belakang langsung kalah jumlah', 'Beban stamina berat'],
    consEn: ['If bypassed on pass one, the backline faces an immediate outnumbered counter', 'Heavy stamina toll'],
    gameplayConnectionId:
      'Aktifkan Counter-Press dan Transition Behavior: CounterPressHold; pastikan pemain memiliki stamina & workRate memadai.',
    gameplayConnectionEn:
      'Enable Counter-Press and CounterPressHold transition behavior; pair with high stamina and work-rate squads.',
    applyInstructions: { counterPress: true, regroup: false, transitionBehavior: 'CounterPressHold' },
    linkedDrill: 'TRANSITION_REACTIONS',
    diagram: {
      zones: [{ x: 52, y: 60, w: 28, h: 24, tone: 'RED', label: '5s Hunt Zone' }],
      nodes: [
        { x: 66, y: 72, label: 'DM', team: 'AWAY' },
        { x: 58, y: 78, label: 'ST', team: 'HOME', highlight: true },
        { x: 74, y: 74, label: 'RW', team: 'HOME', highlight: true },
        { x: 64, y: 62, label: 'CM', team: 'HOME', highlight: true },
      ],
      arrows: [
        { fromX: 58, fromY: 78, toX: 65, toY: 73, kind: 'PRESS' },
        { fromX: 74, fromY: 74, toX: 68, toY: 72, kind: 'PRESS' },
        { fromX: 64, fromY: 62, toX: 66, toY: 70, kind: 'PRESS' },
      ],
    },
  },
  {
    id: 'counterattacks',
    category: 'TRANSITIONS',
    titleId: 'Serangan Balik Cepat (Counterattacks)',
    titleEn: 'Counterattacks',
    subtitleId: 'Eksploitasi ruang di belakang garis pertahanan tinggi lawan segera setelah merebut bola',
    subtitleEn: 'Exploiting open space behind an advanced defensive line immediately upon regain',
    explanationId:
      'Serangan balik memanfaatkan momen transisi ketika bek lawan belum kembali ke posisinya, mengirim umpan vertikal cepat ke pelari dengan kecepatan tinggi.',
    explanationEn:
      'Counterattacks punish opponents caught high upfield by playing fast vertical passes into sprinting forwards before their defensive shape recovers.',
    mechanismId:
      'Membutuhkan umpan pertama yang akurat ke depan (first forward pass) dan 2–3 pelari yang berlari diagonal ke koridor kosong di sisi bek tengah lawan.',
    mechanismEn:
      'Relies on a sharp first vertical pass and 2–3 runners sprinting diagonally into open channels behind advanced full-backs.',
    exampleId: 'Blok rendah/menengah memutus serangan, DM mengirim umpan terobosan ke Advanced Forward dan Inside Forward yang berlari serempak.',
    exampleEn: 'A mid/low block intercepts play and a deep midfielder immediately launches a through-ball to sprinting wide and central forwards.',
    prosId: ['Efisiensi peluang sangat tinggi meski penguasaan bola rendah', 'Efektif meredam tim besar bergaris tinggi'],
    prosEn: ['High xG efficiency even with low possession', 'Punishes aggressive high-line opponents'],
    consId: ['Kurang efektif jika lawan bermain blok rendah rapat', 'Kehilangan bola cepat dapat memaksa tim bertahan terus-menerus'],
    consEn: ['Ineffective against deep passive blocks', 'Turnovers quickly force prolonged defending'],
    gameplayConnectionId:
      'Aktifkan Counter-Attack, Directness: More Direct, dan Transition Behavior: FastCounter; evaluasi lewat Transition Shots & Transition xG.',
    gameplayConnectionEn:
      'Combine Counter-Attack, More Direct passing, and FastCounter transitions; monitor Transition Shots & xG in Match Analysis.',
    applyInstructions: { counterAttack: true, directness: 'More Direct', tempo: 'Higher', transitionBehavior: 'FastCounter' },
    linkedDrill: 'TRANSITION_REACTIONS',
    diagram: {
      nodes: [
        { x: 46, y: 32, label: 'DM', team: 'HOME', highlight: true },
        { x: 24, y: 52, label: 'LW', team: 'HOME', highlight: true },
        { x: 56, y: 56, label: 'ST', team: 'HOME', highlight: true },
        { x: 44, y: 64, label: 'CB', team: 'AWAY' },
        { x: 64, y: 64, label: 'CB', team: 'AWAY' },
      ],
      arrows: [
        { fromX: 46, fromY: 32, toX: 36, toY: 74, kind: 'PASS' },
        { fromX: 24, fromY: 52, toX: 36, toY: 78, kind: 'RUN' },
        { fromX: 56, fromY: 56, toX: 60, toY: 84, kind: 'RUN' },
      ],
    },
  },
  {
    id: 'low_block',
    category: 'OUT_OF_POSSESSION',
    titleId: 'Blok Rendah (Low Block)',
    titleEn: 'Low Block',
    subtitleId: 'Pertahanan rapat di sepertiga sendiri untuk menutup ruang belakang & kotak penalti',
    subtitleEn: 'Deep compact defending in the own third to eliminate space in behind',
    explanationId:
      'Blok rendah memarkir dua atau tiga garis pertahanan rapat di depan kotak penalti guna memaksa lawan melepaskan tembakan jarak jauh atau umpan silang ber-xG rendah.',
    explanationEn:
      'A low block compresses defensive lines near the penalty box, forcing opponents into low-xG long shots or contested crosses.',
    mechanismId:
      'Garis pertahanan rendah + line of engagement rendah + compactness rapat meminimalkan jarak antarlini hingga < 20 meter.',
    mechanismEn:
      'Low defensive line + low engagement line + compact horizontal width eliminates central pockets between the lines.',
    exampleId: '5-3-2 atau 4-4-2 defensif menjaga keunggulan 1-0 di 20 menit terakhir melawan tim penguasaan bola.',
    exampleEn: 'A 5-3-2 or 4-4-2 protecting a 1-0 lead in the final 20 minutes against a dominant possession side.',
    prosId: ['Menghilangkan ancaman umpan terobosan ke belakang bek', 'Menghemat stamina dan menjaga skor tipis'],
    prosEn: ['Neutralizes through-balls in behind', 'Conserves stamina and protects narrow leads'],
    consId: ['Menyerahkan penguasaan bola & Field Tilt ke lawan', 'Rentan tembakan jarak jauh, bola mati, dan tekanan konstan'],
    consEn: ['Surrenders possession and Field Tilt', 'Invites sustained pressure, set pieces, and deflections'],
    gameplayConnectionId:
      'Set Defensive Line: Low, Line of Engagement: Low, Defensive Compactness: Compact, dan Regroup.',
    gameplayConnectionEn:
      'Set Low Defensive Line, Low Line of Engagement, Compact spacing, and Regroup.',
    applyInstructions: { defensiveLine: 'Low', lineOfEngagement: 'Low', defensiveCompactness: 'Compact', regroup: true, counterPress: false },
    linkedDrill: 'COMPACT_BLOCK_DEFENSE',
    diagram: {
      zones: [{ x: 14, y: 12, w: 72, h: 28, tone: 'SKY', label: 'Compact Low Block' }],
      nodes: [
        { x: 24, y: 20, label: 'LB', team: 'HOME' },
        { x: 42, y: 18, label: 'CB', team: 'HOME' },
        { x: 58, y: 18, label: 'CB', team: 'HOME' },
        { x: 76, y: 20, label: 'RB', team: 'HOME' },
        { x: 28, y: 34, label: 'LM', team: 'HOME' },
        { x: 45, y: 32, label: 'CM', team: 'HOME' },
        { x: 55, y: 32, label: 'CM', team: 'HOME' },
        { x: 72, y: 34, label: 'RM', team: 'HOME' },
      ],
      arrows: [],
    },
  },
  {
    id: 'mid_block',
    category: 'OUT_OF_POSSESSION',
    titleId: 'Blok Menengah (Mid Block)',
    titleEn: 'Mid Block',
    subtitleId: 'Keseimbangan zona tengah yang membiarkan CB lawan memegang bola namun memutus jalur tengah',
    subtitleEn: 'Balanced central block conceding harmless CB possession while sealing midfield lanes',
    explanationId:
      'Blok menengah adalah struktur paling fleksibel di sepak bola modern: menjaga energi pemain sekaligus siap menyergap saat lawan mencoba menembus garis tengah.',
    explanationEn:
      'The mid block is modern football’s most balanced defensive posture: conserving stamina while snapping pressing traps at midfield.',
    mechanismId:
      'Garis pertahanan & engagement standar (zona tengah lapangan) mengarahkan umpan lawan ke sayap atau memancing umpan berisiko ke gelandang pivot.',
    mechanismEn:
      'Standard line heights condense the middle third, funneling play wide or baiting passes into central pressing traps.',
    exampleId: '4-4-2 atau 4-1-4-1 blok menengah menutup poros tengah lalu melancarkan transisi vertikal begitu memotong umpan.',
    exampleEn: 'A 4-4-2 or 4-1-4-1 mid block screens the central spine before springing vertical counters on interceptions.',
    prosId: ['Seimbang antara keamanan ruang belakang dan jarak serangan balik', 'Stamina terjaga sepanjang 90 menit'],
    prosEn: ['Balances depth protection with counter-attack distance', 'Sustainable across 90 minutes'],
    consId: ['Bek pengumpan elite (BPD/Regista) lawan bisa leluasa mengirim bola diagonal jika trigger telat'],
    consEn: ['Elite ball-playing defenders can pick diagonal switches if triggers fire too late'],
    gameplayConnectionId:
      'Cocok dengan Defensive Line: Standard, Line of Engagement: Standard, dan Pressing Trigger: MidfieldTurn.',
    gameplayConnectionEn:
      'Pairs with Standard lines and Pressing Trigger: MidfieldTurn.',
    applyInstructions: { defensiveLine: 'Standard', lineOfEngagement: 'Standard', pressing: 'Standard', pressingTrigger: 'MidfieldTurn' },
    linkedDrill: 'COMPACT_BLOCK_DEFENSE',
    diagram: {
      zones: [{ x: 16, y: 34, w: 68, h: 28, tone: 'EMERALD', label: 'Mid Block Spine' }],
      nodes: [
        { x: 24, y: 38, label: 'LB', team: 'HOME' },
        { x: 42, y: 36, label: 'CB', team: 'HOME' },
        { x: 58, y: 36, label: 'CB', team: 'HOME' },
        { x: 76, y: 38, label: 'RB', team: 'HOME' },
        { x: 30, y: 52, label: 'CM', team: 'HOME' },
        { x: 50, y: 50, label: 'CM', team: 'HOME' },
        { x: 70, y: 52, label: 'CM', team: 'HOME' },
        { x: 50, y: 64, label: 'ST', team: 'HOME' },
      ],
      arrows: [],
    },
  },
  {
    id: 'high_block',
    category: 'OUT_OF_POSSESSION',
    titleId: 'Blok Tinggi (High Block)',
    titleEn: 'High Block',
    subtitleId: 'Menekan hingga kotak penalti lawan untuk mencekik build-up sejak sentuhan pertama',
    subtitleEn: 'Pushing defensive lines into the opposition half to suffocate build-up at source',
    explanationId:
      'Blok tinggi mendorong seluruh unit naik bersama untuk mengecilkan lapangan di area lawan, memaksa kiper dan bek lawan membuang bola jauh tanpa akurasi.',
    explanationEn:
      'A high block pushes every line aggressively upward, shrinking the playing area in the opponent half and forcing hurried long clearances.',
    mechanismId:
      'Memerlukan kohesi ketat antara Defensive Line: High, Line of Engagement: High, Sweeper Keeper, serta bek tengah berkecepatan tinggi.',
    mechanismEn:
      'Requires synchronized High lines, a Sweeper Keeper behind the backline, and fast recovery center-backs.',
    exampleId: 'Trio depan 4-3-3 mengunci bek tengah & mencegah umpan pendek kiper (Prevent Short GK Distribution).',
    exampleEn: 'A 4-3-3 front three locks onto center-backs while preventing short goalkeeper distribution.',
    prosId: ['Field Tilt dan dominasi teritorial luar biasa', 'Memaksa kesalahan langsung di depan gawang lawan'],
    prosEn: ['Dominant Field Tilt and territorial control', 'Forces high-value turnovers near goal'],
    consId: ['Sangat rentan umpan lambung ke belakang garis jika tekanan pada pembawa bola terlambat', 'Beban stamina ekstrem'],
    consEn: ['Exposed to balls in behind whenever ball pressure slips', 'Extreme stamina consumption'],
    gameplayConnectionId:
      'Aktifkan Defensive Line: High, Line of Engagement: High, Pressing: High/Urgent, dan Prevent Short GK.',
    gameplayConnectionEn:
      'Combine High Defensive Line, High Engagement, High/Urgent Pressing, and Prevent Short GK.',
    applyInstructions: { defensiveLine: 'High', lineOfEngagement: 'High', pressing: 'High', preventShortGk: true },
    linkedDrill: 'HIGH_PRESS_TRAPS',
    diagram: {
      zones: [{ x: 14, y: 58, w: 72, h: 30, tone: 'RED', label: 'High Press Block' }],
      nodes: [
        { x: 50, y: 24, label: 'SK', team: 'HOME' },
        { x: 36, y: 48, label: 'CB', team: 'HOME' },
        { x: 64, y: 48, label: 'CB', team: 'HOME' },
        { x: 24, y: 76, label: 'LW', team: 'HOME', highlight: true },
        { x: 50, y: 82, label: 'ST', team: 'HOME', highlight: true },
        { x: 76, y: 76, label: 'RW', team: 'HOME', highlight: true },
        { x: 38, y: 86, label: 'CB', team: 'AWAY' },
        { x: 62, y: 86, label: 'CB', team: 'AWAY' },
      ],
      arrows: [
        { fromX: 50, fromY: 82, toX: 62, toY: 86, kind: 'PRESS' },
        { fromX: 24, fromY: 76, toX: 38, toY: 86, kind: 'PRESS' },
      ],
    },
  },
  {
    id: 'positional_play',
    category: 'IN_POSSESSION',
    titleId: 'Positional Play (Juego de Posición)',
    titleEn: 'Positional Play (Juego de Posición)',
    subtitleId: 'Penempatan pemain pada zona ruang presisi untuk menciptakan keunggulan jumlah & posisi',
    subtitleEn: 'Occupying structured pitch zones to create numerical, positional, and qualitative superiorities',
    explanationId:
      'Positional Play membagi lapangan menjadi 5 koridor vertikal dan beberapa zona horizontal. Pemain tidak bertumpuk di koridor yang sama agar selalu tersedia sudut umpan diagonal.',
    explanationEn:
      'Positional Play partitions the pitch into 5 vertical channels so teammates rarely occupy the same vertical or horizontal line, guaranteeing diagonal passing lanes.',
    mechanismId:
      'Mengandalkan sirkulasi sabar (Possession Retention: High) untuk menggeser blok lawan dari satu sisi ke sisi lain hingga celah half-space terbuka.',
    mechanismEn:
      'Uses patient circulation (High Possession Retention) to shift the defensive block side-to-side until a half-space pocket opens.',
    exampleId: 'Struktur serang 3-2-5: dua winger menahan garis tepi, dua #8/AM mengisi half-space, striker mengunci bek tengah.',
    exampleEn: 'A 3-2-5 attacking shape pinning the backline with wide wingers, twin half-space creators, and a central striker.',
    prosId: ['Kontrol penuh atas penguasaan bola dan transisi bertahan yang rapi', 'Menciptakan peluang berkualitas (xG) konsisten'],
    prosEn: ['Total territorial control and clean rest-defense', 'Consistently manufactures high-xG cutbacks'],
    consId: ['Membutuhkan kecerdasan taktik, first touch, dan passing tinggi di seluruh lini'],
    consEn: ['Requires high passing, first touch, and tactical IQ across all positions'],
    gameplayConnectionId:
      'Gunakan Possession Retention: High, Shorter passing, dan pantau skor 5 koridor pada Tactical Board.',
    gameplayConnectionEn:
      'Set High Possession Retention and Shorter passing, then balance all 5 corridors on the Tactical Board.',
    recommendedFormation: '3-2-4-1',
    applyInstructions: { possessionRetention: 'High', directness: 'Shorter', playOutFromBack: true, workBallIntoBox: true },
    linkedDrill: 'POSITIONAL_ROTATIONS',
    diagram: {
      zones: [
        { x: 20, y: 50, w: 20, h: 42, tone: 'EMERALD', label: 'L-HS' },
        { x: 60, y: 50, w: 20, h: 42, tone: 'EMERALD', label: 'R-HS' },
      ],
      nodes: [
        { x: 10, y: 74, label: 'LW', team: 'HOME' },
        { x: 30, y: 70, label: 'AM', team: 'HOME', highlight: true },
        { x: 50, y: 84, label: 'ST', team: 'HOME' },
        { x: 70, y: 70, label: 'AM', team: 'HOME', highlight: true },
        { x: 90, y: 74, label: 'RW', team: 'HOME' },
        { x: 36, y: 48, label: 'DM', team: 'HOME' },
        { x: 64, y: 48, label: 'DM', team: 'HOME' },
      ],
      arrows: [
        { fromX: 36, fromY: 48, toX: 70, toY: 70, kind: 'PASS' },
        { fromX: 70, fromY: 70, toX: 90, toY: 74, kind: 'PASS' },
      ],
    },
  },
  {
    id: 'rest_defense',
    category: 'MODERN_CONCEPTS',
    titleId: 'Rest Defense (Pertahanan Saat Menyerang)',
    titleEn: 'Rest Defense',
    subtitleId: 'Struktur penjagaan bek & pivot di belakang bola saat tim sedang menyerang',
    subtitleEn: 'Defensive protection structure positioned behind the ball while attacking',
    explanationId:
      'Rest Defense adalah asuransi anti-serangan balik: bagaimana 3–5 pemain belakang memosisikan diri saat tim menekan di area lawan sehingga transisi lawan langsung terhenti.',
    explanationEn:
      'Rest Defense is counter-attack insurance: positioning 3–5 deeper players cleanly behind the ball during attacks so opposition breaks die instantly.',
    mechanismId:
      'Idealnya tim menjaga keunggulan +1 atas striker lawan yang ditinggal di depan (misal 3 bek + 2 DM menjaga 2 striker lawan = bentuk 3-2).',
    mechanismEn:
      'Aim for a +1 numerical edge against staying-up forwards (e.g., 3-2 or 2-3 rest-defense shape against two strikers).',
    exampleId: 'Inverted Full-Back merapat menjadi bek tengah ke-3 bersama dua CB dan satu Anchor Man saat sisi lain melakukan overlap.',
    exampleEn: 'An Inverted Full-Back tucks into a back three alongside two CBs and an Anchor Man while the far flank overlaps.',
    prosId: ['Memangkas peluang serangan balik lawan secara drastis', 'Memungkinkan tim menyerang lebih lama dan konstan'],
    prosEn: ['Cuts opposition counter-attack xG dramatically', 'Sustains waves of attacking pressure'],
    consId: ['Terlalu banyak pemain di rest-defense (5+) mengurangi daya dobrak di kotak penalti'],
    consEn: ['Committing too many players to rest-defense starves box presence'],
    gameplayConnectionId:
      'Tactical Board menampilkan penghitung Rest-Defense secara langsung; jika ≤ 2 pemain, Match Diagnosis akan memperingatkan risiko serangan balik.',
    gameplayConnectionEn:
      'The Tactical Board displays live Rest-Defense counts; leaving ≤ 2 players back triggers counter-attack risk warnings.',
    linkedDrill: 'COMPACT_BLOCK_DEFENSE',
    diagram: {
      zones: [{ x: 20, y: 26, w: 60, h: 24, tone: 'SKY', label: '3-2 Rest Defense' }],
      nodes: [
        { x: 28, y: 34, label: 'IFB', team: 'HOME', highlight: true },
        { x: 50, y: 32, label: 'CB', team: 'HOME', highlight: true },
        { x: 72, y: 34, label: 'CB', team: 'HOME', highlight: true },
        { x: 38, y: 46, label: 'DM', team: 'HOME', highlight: true },
        { x: 62, y: 46, label: 'DM', team: 'HOME', highlight: true },
        { x: 46, y: 40, label: 'ST', team: 'AWAY' },
      ],
      arrows: [],
    },
  },
  {
    id: 'overloads',
    category: 'MODERN_CONCEPTS',
    titleId: 'Overload & Isolasi (Overloads)',
    titleEn: 'Overloads & Isolation',
    subtitleId: 'Menumpuk keunggulan jumlah di satu sisi untuk membongkar blok atau memindahkan bola ke sisi kosong',
    subtitleEn: 'Concentrating numerical superiority on one flank to break through or switch to an isolated runner',
    explanationId:
      'Overload menciptakan situasi 3v2 atau 4v3 di satu area sehingga lawan terpaksa menggeser bloknya. Ketika seluruh pertahanan lawan tertarik ke satu sisi, umpan silang diagonal ke sisi lemah membuka duel 1v1 ideal.',
    explanationEn:
      'Overloads build 3v2 or 4v3 advantages in one zone, forcing the defense to shift over and leaving the far side isolated for a lethal switch.',
    mechanismId:
      'Kombinasikan Attack Focus (Left/Right) dengan Mezzala + Wing-Back di sisi overload serta Inside Forward eksplosif di sisi seberang.',
    mechanismEn:
      'Pair Attack Focus on one side with a Mezzala + Wing-Back overload while keeping a clinical runner isolated on the weak side.',
    exampleId: 'Overload sisi kiri (LB + Mezzala + LW) menarik blok kanan lawan, lalu bola dipindah ke RW yang bebas di tiang jauh.',
    exampleEn: 'Overloading the left flank draws the entire defensive block over, unlocking a diagonal switch to an isolated RW.',
    prosId: ['Membongkar pertahanan rapat tanpa mengandalkan dribel individu semata', 'Memaksimalkan winger cepat di sisi lemah'],
    prosEn: ['Unlocks deep blocks collectively', 'Maximizes pacey weak-side wingers in 1v1 duels'],
    consId: ['Jika bola direbut di zona overload, sisi seberang terbuka lebar untuk serangan balik'],
    consEn: ['Losing the ball inside an overload exposes massive space on the far side'],
    gameplayConnectionId:
      'Gunakan Attack Focus + penempatan bebas pada Tactical Board In-Possession untuk menciptakan asimetri overload.',
    gameplayConnectionEn:
      'Use Attack Focus plus free In-Possession positioning on the Tactical Board to engineer intentional overloads.',
    linkedDrill: 'POSITIONAL_ROTATIONS',
    diagram: {
      zones: [
        { x: 6, y: 54, w: 34, h: 30, tone: 'EMERALD', label: '4v2 Overload' },
        { x: 74, y: 66, w: 20, h: 20, tone: 'AMBER', label: '1v1 Isolate' },
      ],
      nodes: [
        { x: 14, y: 62, label: 'LB', team: 'HOME', highlight: true },
        { x: 28, y: 60, label: 'CM', team: 'HOME', highlight: true },
        { x: 16, y: 78, label: 'LW', team: 'HOME', highlight: true },
        { x: 34, y: 74, label: 'AM', team: 'HOME', highlight: true },
        { x: 84, y: 76, label: 'RW', team: 'HOME', highlight: true },
        { x: 22, y: 70, label: 'RB', team: 'AWAY' },
        { x: 34, y: 66, label: 'DM', team: 'AWAY' },
      ],
      arrows: [{ fromX: 34, fromY: 74, toX: 84, toY: 76, kind: 'PASS' }],
    },
  },
  {
    id: 'half_space',
    category: 'MODERN_CONCEPTS',
    titleId: 'Koridor Half-Space',
    titleEn: 'Half-Space Channels',
    subtitleId: 'Dua koridor emas antara garis tepi dan poros tengah yang paling sulit dikawal lawan',
    subtitleEn: 'The two vertical channels between touchline and center that create maximal passing angles',
    explanationId:
      'Half-space memberi sudut pandang diagonal ke seluruh kotak penalti tanpa terhimpit garis tepi maupun kepadatan bek tengah di poros pusat.',
    explanationEn:
      'Half-spaces offer diagonal sightlines across the entire box without being trapped by the touchline or crowded by dual center-backs.',
    mechanismId:
      'Mezzala, Inverted Winger, dan Advanced Playmaker menerima bola di half-space menghadap gawang, menciptakan dilema bagi CB dan FB lawan.',
    mechanismEn:
      'Mezzalas, Inverted Wingers, and Playmakers receive open-bodied in half-spaces, forcing marking dilemmas between center-backs and full-backs.',
    exampleId: 'Umpan potong (cutback) dari half-space kanan setelah kombinasi underlap gelandang tengah.',
    exampleEn: 'Low cutbacks delivered from the right half-space following a midfield underlapping run.',
    prosId: ['Menghasilkan sudut umpan terobosan dan umpan silang diagonal terbaik', 'Memecah koordinasi bek tengah dan bek sayap lawan'],
    prosEn: ['Creates the highest-value diagonal through-balls and cutbacks', 'Splits CB and FB marking responsibilities'],
    consId: ['Menumpuk terlalu banyak pemain di half-space tanpa lebar sayap membuat area mudah dipadati'],
    consEn: ['Crowding half-spaces without touchline width lets defenses collapse easily'],
    gameplayConnectionId:
      'Tactical Board secara khusus melacak jumlah penghuni Half-Space Kiri & Kanan dan memberi bonus kreativitas peluang.',
    gameplayConnectionEn:
      'The Tactical Board explicitly tracks Left & Right Half-Space occupancy and boosts chance creation quality.',
    applyInstructions: { underlapFlanks: true },
    linkedDrill: 'BUILD_UP_PROGRESSION',
    diagram: {
      zones: [
        { x: 21, y: 22, w: 19, h: 68, tone: 'EMERALD', label: 'Left HS' },
        { x: 60, y: 22, w: 19, h: 68, tone: 'EMERALD', label: 'Right HS' },
      ],
      nodes: [
        { x: 30, y: 68, label: 'MEZ', team: 'HOME', highlight: true },
        { x: 70, y: 68, label: 'IW', team: 'HOME', highlight: true },
        { x: 50, y: 84, label: 'ST', team: 'HOME' },
      ],
      arrows: [
        { fromX: 30, fromY: 68, toX: 50, toY: 84, kind: 'PASS' },
        { fromX: 70, fromY: 68, toX: 50, toY: 84, kind: 'PASS' },
      ],
    },
  },
  {
    id: 'third_man_runs',
    category: 'IN_POSSESSION',
    titleId: 'Pergerakan Orang Ketiga (Third-Man Runs)',
    titleEn: 'Third-Man Runs',
    subtitleId: 'Pola umpan A → B → C untuk menembus pengawalan man-marking ketat',
    subtitleEn: 'A → B → C wall-pass combinations that defeat tight man-marking schemes',
    explanationId:
      'Ketika Pemain A tidak bisa mengumpan langsung ke Pemain C yang dijaga ketat, A mengumpan ke Pemain B (lay-off) yang langsung memantulkan bola ke jalur lari C yang sudah menghadap gawang.',
    explanationEn:
      'When Player A cannot pass directly to Player C, A plays into wall-player B who lays it off first-time into C’s forward run facing goal.',
    mechanismId:
      'Memerlukan penyerang/gelandang pantul (Deep-Lying Forward / False Nine) dan gelandang pelari (Box-to-Box / Shadow Striker / Mezzala) dengan offTheBall tinggi.',
    mechanismEn:
      'Requires a wall-player (DLF/False Nine) plus a blind-side runner (Mezzala/Shadow Striker) with strong off-the-ball movement.',
    exampleId: 'CB (A) mengumpan vertikal ke Striker (B) yang memantulkan satu sentuhan ke Mezzala (C) yang berlari menembus garis tengah.',
    exampleEn: 'CB (A) fires into the DLF (B), who lays off first-time into the Mezzala (C) breaking the midfield line.',
    prosId: ['Membongkar tekanan man-to-man secara instan', 'Penerima ketiga menerima bola dalam posisi berlari menghadap gawang'],
    prosEn: ['Shreds man-to-man pressing instantly', 'Third man receives at speed facing forward'],
    consId: ['Menuntut sinkronisasi timing tinggi dan first touch akurat agar bola tidak lepas'],
    consEn: ['Demands crisp first touch and high tactical familiarity for timing'],
    gameplayConnectionId:
      'Kombinasi Familiarity tinggi + Deep-Lying Forward + Mezzala/Shadow Striker meningkatkan frekuensi Progressive Passes & Key Passes di Match Engine.',
    gameplayConnectionEn:
      'High familiarity + Deep-Lying Forward + Mezzala/Shadow Striker boosts Progressive Passes and Key Passes in the Match Engine.',
    linkedDrill: 'BUILD_UP_PROGRESSION',
    diagram: {
      nodes: [
        { x: 40, y: 34, label: 'A:CB', team: 'HOME' },
        { x: 52, y: 66, label: 'B:DLF', team: 'HOME', highlight: true },
        { x: 68, y: 54, label: 'C:MEZ', team: 'HOME', highlight: true },
      ],
      arrows: [
        { fromX: 40, fromY: 34, toX: 52, toY: 66, kind: 'PASS' },
        { fromX: 52, fromY: 66, toX: 64, toY: 74, kind: 'PASS' },
        { fromX: 68, fromY: 54, toX: 64, toY: 76, kind: 'RUN' },
      ],
    },
  },
  {
    id: 'overlapping',
    category: 'IN_POSSESSION',
    titleId: 'Overlapping Sayap (Overlapping)',
    titleEn: 'Overlapping Runs',
    subtitleId: 'Bek sayap berlari memutari sisi luar winger untuk menciptakan 2v1 di tepi lapangan',
    subtitleEn: 'Full-back surging outside the winger to engineer a 2v1 flank overload',
    explanationId:
      'Ketika winger atau Inside Forward menarik bek sayap lawan ke arah tengah, bek sayap Anda melesat di sisi luar garis tepi untuk menerima umpan dan mengirim umpan silang bersih.',
    explanationEn:
      'As an Inside Forward drags the opposing full-back inward, your Wing-Back sprints outside along the touchline to deliver an uncontested cross or cutback.',
    mechanismId:
      'Mengharuskan gelandang tengah (Carrilero/DM) atau bek tengah menggeser posisi menutup ruang di belakang bek sayap yang naik.',
    mechanismEn:
      'Requires a Carrilero or DM to cover the vacated wide flank behind the advancing Wing-Back.',
    exampleId: 'Inside Forward kanan memotong ke dalam menarik LB lawan, RB melaju di garis tepi menerima umpan terobosan.',
    exampleEn: 'Right Inside Forward cuts inside pinning the LB while the RB overlaps down the touchline.',
    prosId: ['Membuka umpan silang dan cutback berkualitas tinggi', 'Memaksa bek lawan membuat keputusan sulit (2v1)'],
    prosEn: ['Creates clean cutbacks and crosses', 'Forces 2v1 dilemmas on wide defenders'],
    consId: ['Meninggalkan koridor sayap terbuka bila serangan terputus', 'Beban stamina bek sayap tinggi'],
    consEn: ['Exposes wide channels on turnovers', 'High stamina demand on full-backs'],
    gameplayConnectionId:
      'Aktifkan Overlap Flanks pada Tactical Instructions dan pasangkan Inside Forward dengan Wing-Back/Complete Wing-Back.',
    gameplayConnectionEn:
      'Enable Overlap Flanks and pair Inside Forwards with Wing-Backs or Complete Wing-Backs.',
    applyInstructions: { overlapFlanks: true, width: 'Wide' },
    linkedDrill: 'POSITIONAL_ROTATIONS',
    diagram: {
      nodes: [
        { x: 84, y: 40, label: 'WB', team: 'HOME', highlight: true },
        { x: 76, y: 66, label: 'IF', team: 'HOME' },
        { x: 78, y: 74, label: 'LB', team: 'AWAY' },
      ],
      arrows: [
        { fromX: 76, fromY: 66, toX: 62, toY: 74, kind: 'RUN' },
        { fromX: 84, fromY: 40, toX: 90, toY: 82, kind: 'RUN' },
        { fromX: 66, fromY: 72, toX: 88, toY: 82, kind: 'PASS' },
      ],
    },
  },
  {
    id: 'underlapping',
    category: 'IN_POSSESSION',
    titleId: 'Underlapping Half-Space (Underlapping)',
    titleEn: 'Underlapping Runs',
    subtitleId: 'Tusukan ke sisi dalam winger menuju half-space dan area kotak penalti',
    subtitleEn: 'Interior runs inside the touchline winger into half-space and penalty box pockets',
    explanationId:
      'Kebalikan dari overlap: winger menjaga lebar ekstrem di garis tepi untuk menahan bek sayap lawan, sementara gelandang (#8/Mezzala) atau bek sayap menusuk celah di antara bek tengah dan bek sayap lawan.',
    explanationEn:
      'The inverse of an overlap: a wide winger pins the full-back on the touchline while a Mezzala or full-back bursts through the interior channel between CB and FB.',
    mechanismId:
      'Sangat efektif melawan blok rendah rapat karena tusukan langsung menuju zona tembak tinggi dan mengacaukan garis offside lawan.',
    mechanismEn:
      'Deadly against compact blocks because runs penetrate directly toward the six-yard cutback lane.',
    exampleId: 'Winger kanan mengunci LB di tepi, Mezzala kanan menusuk ke dalam menerima umpan terobosan pendek ke garis akhir.',
    exampleEn: 'Right Winger pins the LB wide while the right Mezzala underlaps inside onto a reverse pass.',
    prosId: ['Menyerang titik buta (blind-side) bek tengah & bek sayap', 'Menjaga lebar sekaligus penetrasi vertikal'],
    prosEn: ['Attacks the blind-side gap between CB and FB', 'Preserves width while penetrating vertically'],
    consId: ['Membutuhkan ketepatan waktu agar tidak terjebak offside', 'Mengurangi pemain di lini tengah jika bola lepas'],
    consEn: ['Requires sharp timing to beat the offside line', 'Empties midfield cover if intercepted'],
    gameplayConnectionId:
      'Aktifkan Underlap Flanks dan pasangkan Winger murni dengan Mezzala atau Inverted Wing-Back.',
    gameplayConnectionEn:
      'Enable Underlap Flanks and pair touchline Wingers with Mezzalas or Inverted Wing-Backs.',
    applyInstructions: { underlapFlanks: true },
    linkedDrill: 'POSITIONAL_ROTATIONS',
    diagram: {
      nodes: [
        { x: 88, y: 68, label: 'W', team: 'HOME' },
        { x: 68, y: 54, label: 'MEZ', team: 'HOME', highlight: true },
        { x: 80, y: 76, label: 'LB', team: 'AWAY' },
        { x: 62, y: 78, label: 'CB', team: 'AWAY' },
      ],
      arrows: [
        { fromX: 68, fromY: 54, toX: 72, toY: 84, kind: 'RUN' },
        { fromX: 88, fromY: 68, toX: 74, toY: 82, kind: 'PASS' },
      ],
    },
  },
  {
    id: 'defensive_transitions',
    category: 'TRANSITIONS',
    titleId: 'Transisi Bertahan (Defensive Transitions)',
    titleEn: 'Defensive Transitions',
    subtitleId: 'Reaksi kolektif dalam 3–6 detik pertama setelah tim kehilangan bola',
    subtitleEn: 'Collective reaction during the critical 3–6 seconds immediately after losing possession',
    explanationId:
      'Mayoritas gol di sepak bola modern lahir dari transisi bertahan yang terlambat. Tim harus memilih keputusan kolektif yang jelas: Counter-Press segera atau Regroup menutup poros tengah.',
    explanationEn:
      'A huge share of modern goals stem from disorganized defensive transitions. Teams must commit clearly to either immediate Counter-Press or structured Regrouping.',
    mechanismId:
      'Jika jarak pemain dekat bola rapat, lakukan counter-press; jika struktur teregang, bek menunda (delay) pembawa bola sambil gelandang berlari mundur menutup tengah.',
    mechanismEn:
      'When proximity around the ball is tight, counter-press; when stretched, delay the carrier while midfielders sprint back to protect central lanes.',
    exampleId: 'Pelanggaran taktis terukur atau delay oleh Anchor Man memberi waktu 4 detik bagi Wing-Back kembali ke posisinya.',
    exampleEn: 'An Anchor Man delays the counter-carrier for 4 seconds so overlapping Wing-Backs recover their defensive line.',
    prosId: ['Menekan kebobolan dari serangan balik cepat', 'Menstabilkan momentum ketika menghadapi tim vertikal'],
    prosEn: ['Cuts goals conceded on the break', 'Stabilizes momentum against direct vertical teams'],
    consId: ['Keraguan antara press dan mundur menciptakan ruang kosong di belakang gelandang'],
    consEn: ['Hesitating between pressing and dropping splits the team in half'],
    gameplayConnectionId:
      'Atur posisi Defensive Transition secara langsung di Tactical Board 4-fase dan pilih Transition Behavior yang selaras.',
    gameplayConnectionEn:
      'Configure your Defensive Transition shape directly on the 4-phase Tactical Board and set aligned Transition Behavior.',
    applyInstructions: { transitionBehavior: 'ImmediateRegroup', regroup: true, counterPress: false },
    linkedDrill: 'TRANSITION_REACTIONS',
    diagram: {
      nodes: [
        { x: 50, y: 54, label: 'AM', team: 'AWAY' },
        { x: 26, y: 60, label: 'WB', team: 'HOME', highlight: true },
        { x: 74, y: 60, label: 'WB', team: 'HOME', highlight: true },
        { x: 50, y: 44, label: 'DM', team: 'HOME', highlight: true },
        { x: 40, y: 30, label: 'CB', team: 'HOME' },
        { x: 60, y: 30, label: 'CB', team: 'HOME' },
      ],
      arrows: [
        { fromX: 26, fromY: 60, toX: 24, toY: 36, kind: 'RUN' },
        { fromX: 74, fromY: 60, toX: 76, toY: 36, kind: 'RUN' },
        { fromX: 50, fromY: 44, toX: 50, toY: 52, kind: 'PRESS' },
      ],
    },
  },
  {
    id: 'attacking_transitions',
    category: 'TRANSITIONS',
    titleId: 'Transisi Menyerang (Attacking Transitions)',
    titleEn: 'Attacking Transitions',
    subtitleId: 'Keputusan 3 detik pertama setelah merebut bola: serang cepat atau amankan ritme',
    subtitleEn: 'First 3-second decision after winning possession: strike vertically or secure control',
    explanationId:
      'Begitu bola direbut, lawan masih dalam bentuk menyerang. Tim dapat memilih menghukum ruang terbuka secara langsung (FastCounter) atau mengamankan umpan pertama untuk membangun kontrol (ControlledBuild).',
    explanationEn:
      'Immediately upon winning the ball, the opponent is still in attacking shape. Strike vertically into open space (FastCounter) or secure pass one to control tempo (ControlledBuild).',
    mechanismId:
      'Kunci transisi menyerang adalah satu umpan keluar dari kepungan counter-press lawan menuju outlet bebas di sisi lemah atau striker.',
    mechanismEn:
      'The key is one clean exit pass out of the opponent’s counter-press toward a free weak-side outlet or striker.',
    exampleId: 'Intersepsi gelandang → umpan cepat keluar kepungan ke gelandang serang → umpan terobosan ke sayap cepat.',
    exampleEn: 'Midfield interception → crisp escape pass to the #10 → vertical through-ball to a sprinting winger.',
    prosId: ['Menghasilkan peluang xG terbesar dalam sepak bola', 'Menghukum lawan yang terlalu agresif menyerang'],
    prosEn: ['Produces the highest-value chances in football', 'Punishes over-committed opponents'],
    consId: ['Memaksa umpan vertikal saat tidak ada pelari hanya mengembalikan bola langsung ke lawan'],
    consEn: ['Forcing vertical passes without runners immediately hands possession back'],
    gameplayConnectionId:
      'Atur Attacking Transition pada papan taktik 4-fase untuk menentukan outlet lari saat merebut bola.',
    gameplayConnectionEn:
      'Shape your Attacking Transition runners on the 4-phase Tactical Board to define immediate counter outlets.',
    applyInstructions: { transitionBehavior: 'FastCounter', counterAttack: true },
    linkedDrill: 'TRANSITION_REACTIONS',
    diagram: {
      nodes: [
        { x: 46, y: 40, label: 'CM', team: 'HOME', highlight: true },
        { x: 54, y: 56, label: 'AM', team: 'HOME', highlight: true },
        { x: 80, y: 66, label: 'RW', team: 'HOME', highlight: true },
        { x: 52, y: 74, label: 'ST', team: 'HOME' },
      ],
      arrows: [
        { fromX: 46, fromY: 40, toX: 54, toY: 56, kind: 'PASS' },
        { fromX: 54, fromY: 56, toX: 78, toY: 82, kind: 'PASS' },
        { fromX: 80, fromY: 66, toX: 78, toY: 84, kind: 'RUN' },
      ],
    },
  },
  {
    id: 'set_pieces',
    category: 'TRANSITIONS',
    titleId: 'Bola Mati (Set Pieces)',
    titleEn: 'Set Pieces',
    subtitleId: 'Skema sudut, tendangan bebas, lemparan jauh, dan pertahanan bola mati terukur',
    subtitleEn: 'Engineered corners, free kicks, long throws, and zonal/hybrid set-piece defending',
    explanationId:
      'Sekitar 25–30% gol di liga kompetitif berasal dari bola mati. Penugasan kaki penendang (In-Swinger vs Out-Swinger), blok penghalang, dan struktur jaga tiang jauh memberi selisih poin besar dalam satu musim.',
    explanationEn:
      'Roughly 25–30% of league goals come from set pieces. Matching delivery swing (in-swinger vs out-swinger) with aerial targets and rest-defense cover adds vital points.',
    mechanismId:
      'Gunakan kombinasi pelari tiang dekat untuk flick-on, target utama di titik penalti, pengumpul bola kedua di tepi kotak, dan minimal 1–2 bek cepat di garis tengah.',
    mechanismEn:
      'Coordinate near-post flick-on runners, central aerial targets, edge-of-box rebound shooters, and 1–2 fast rest-defense protectors.',
    exampleId: 'Sepak pojok In-Swinger kiri oleh kaki kanan menuju tiang dekat + 2 pelari di tiang jauh.',
    exampleEn: 'Right-footed left-side in-swinging corner targeting a near-post flick-on with two back-post crashers.',
    prosId: ['Sumber gol andal saat permainan terbuka buntu melawan blok rendah', 'Memberi keunggulan signifikan di laga ketat'],
    prosEn: ['Reliable goal source against stubborn low blocks', 'Decisive edge in tight matches'],
    consId: ['Mengirim terlalu banyak pemain ke kotak penalti membuka serangan balik mematikan'],
    consEn: ['Over-committing bodies into the box exposes lethal counter-attacks'],
    gameplayConnectionId:
      'Kelola skema lengkap di sub-modul Bola Mati dan pantau Set-Piece xG di Match Analysis.',
    gameplayConnectionEn:
      'Configure full routines in the Set Pieces sub-panel and audit Set-Piece xG in Match Analysis.',
    linkedDrill: 'SET_PIECE_EXECUTION',
    diagram: {
      zones: [{ x: 30, y: 80, w: 40, h: 16, tone: 'AMBER', label: '6-Yard Target' }],
      nodes: [
        { x: 94, y: 94, label: 'CK', team: 'HOME', highlight: true },
        { x: 60, y: 86, label: 'CB', team: 'HOME', highlight: true },
        { x: 42, y: 86, label: 'ST', team: 'HOME' },
        { x: 50, y: 68, label: 'CM', team: 'HOME' },
        { x: 46, y: 46, label: 'FB', team: 'HOME' },
      ],
      arrows: [
        { fromX: 94, fromY: 94, toX: 60, toY: 86, kind: 'PASS' },
        { fromX: 60, fromY: 86, toX: 46, toY: 92, kind: 'RUN' },
      ],
    },
  },
  {
    id: 'tactical_evolution',
    category: 'HISTORY_PROBLEM_SOLVING',
    titleId: 'Evolusi Taktik Sepak Bola',
    titleEn: 'Tactical Evolution',
    subtitleId: 'Perjalanan dari WM klasik, Total Football, 4-4-2 zonal, hingga fleksibilitas 3-2-5 modern',
    subtitleEn: 'From classic WM and Total Football to zonal 4-4-2 and fluid 3-2-5 modern structures',
    explanationId:
      'Taktik sepak bola selalu berevolusi secara dialektis: setiap inovasi serangan melahirkan penawar bertahan baru, yang kemudian memicu inovasi peran hibrida baru.',
    explanationEn:
      'Football tactics evolve dialectically: every attacking breakthrough spawns a defensive countermeasure, which then inspires new hybrid roles.',
    mechanismId:
      'Era modern menggabungkan prinsip pressing zonal Arrigo Sacchi, rotasi posisi Rinus Michels/Cruyff, dan peran hibrida (Inverted FB, Libero, Half-Back) untuk mengubah formasi tanpa mengganti pemain.',
    mechanismEn:
      'Modern football blends Sacchi’s compact zonal pressing, Cruyff’s positional rotations, and hybrid roles to morph shapes seamlessly.',
    exampleId: 'Perubahan dari bek sayap klasik penjaga garis tepi menjadi Inverted Full-Back yang membentuk 3 bek atau pivot ganda.',
    exampleEn: 'Evolution from stay-at-home full-backs into inverted full-backs creating back threes or double pivots.',
    prosId: ['Memahami evolusi membantu manajer membaca maksud taktik lawan dengan cepat'],
    prosEn: ['Understanding evolution sharpens live recognition of opposition tactical schemes'],
    consId: ['Meniru tren modern tanpa kecocokan profil pemain sering berakhir kontraproduktif'],
    consEn: ['Copying modern trends without fitting player profiles frequently backfires'],
    gameplayConnectionId:
      'Pantau evolusi taktik klub Anda sendiri dari musim ke musim di tab Tactical History.',
    gameplayConnectionEn:
      'Track your own club’s tactical evolution week-by-week inside the Tactical History tab.',
    linkedDrill: 'POSITIONAL_ROTATIONS',
    diagram: {
      nodes: [
        { x: 24, y: 28, label: '1974', team: 'HOME' },
        { x: 50, y: 48, label: '1990', team: 'HOME' },
        { x: 76, y: 72, label: '2026', team: 'HOME', highlight: true },
      ],
      arrows: [
        { fromX: 24, fromY: 28, toX: 50, toY: 48, kind: 'PASS' },
        { fromX: 50, fromY: 48, toX: 76, toY: 72, kind: 'PASS' },
      ],
    },
  },
  {
    id: 'historical_systems',
    category: 'HISTORY_PROBLEM_SOLVING',
    titleId: 'Sistem Taktik Historis',
    titleEn: 'Historical Tactical Systems',
    subtitleId: 'Catenaccio Italia, Total Football Belanda, Milan 4-4-2 Sacchi, dan Tiki-Taka Barcelona',
    subtitleEn: 'Italian Catenaccio, Dutch Total Football, Sacchi’s 4-4-2, and Guardiola’s Tiki-Taka',
    explanationId:
      'Sistem legendaris seperti Catenaccio (libero sapu bersih + serangan balik klinis), Total Football (pertukaran posisi cair), dan 4-4-2 zonal Sacchi (jarak vertikal 25m + jebakan offside) masih menjadi DNA sepak bola modern.',
    explanationEn:
      'Landmark systems like Catenaccio (sweeper + clinical counters), Total Football (fluid interchanges), and Sacchi’s compressed 4-4-2 remain embedded in modern coaching.',
    mechanismId:
      'Setiap sistem historis lahir dari cara memaksimalkan ruang dan menutupi kelemahan spesifik eranya.',
    mechanismEn:
      'Each historical system solved a specific spatial problem of its era by maximizing either compactness, fluidity, or central control.',
    exampleId: 'Catenaccio modern kini hadir sebagai blok rendah 5-3-2 disiplin dengan transisi cepat ke dua striker.',
    exampleEn: 'Modern Catenaccio lives on as a disciplined 5-3-2 low block springing rapid dual-striker transitions.',
    prosId: ['Menyediakan cetak biru teruji untuk berbagai profil skuad (bawah hingga elite)'],
    prosEn: ['Provides battle-tested blueprints for underdog and elite squads alike'],
    consId: ['Perlu penyesuaian tempo & aturan offside modern agar tetap efektif'],
    consEn: ['Must be adapted to modern pressing speed and spacing'],
    gameplayConnectionId:
      'Jelajahi 12 filosofi siap pakai di tab Tactical Systems dan bandingkan skor kompatibilitas skuad Anda.',
    gameplayConnectionEn:
      'Explore 12 ready-to-apply philosophies in Tactical Systems with live squad compatibility scoring.',
    recommendedFormation: '4-4-2',
    diagram: {
      nodes: [
        { x: 50, y: 18, label: 'LIB', team: 'HOME', highlight: true },
        { x: 24, y: 30, label: 'CB', team: 'HOME' },
        { x: 50, y: 30, label: 'CB', team: 'HOME' },
        { x: 76, y: 30, label: 'CB', team: 'HOME' },
        { x: 36, y: 56, label: 'CM', team: 'HOME' },
        { x: 64, y: 56, label: 'CM', team: 'HOME' },
        { x: 38, y: 82, label: 'ST', team: 'HOME' },
        { x: 62, y: 82, label: 'ST', team: 'HOME' },
      ],
      arrows: [{ fromX: 50, fromY: 18, toX: 50, toY: 46, kind: 'RUN' }],
    },
  },
  {
    id: 'famous_philosophies',
    category: 'HISTORY_PROBLEM_SOLVING',
    titleId: 'Filosofi Taktik Terkenal',
    titleEn: 'Famous Tactical Philosophies',
    subtitleId: 'Perbandingan Juego de Posición, Gegenpressing, Vertical Tiki-Taka, dan Pragmatic Counter',
    subtitleEn: 'Comparing Juego de Posición, Gegenpressing, Vertical Tiki-Taka, and Pragmatic Counter',
    explanationId:
      'Filosofi permainan mendefinisikan cara pandang manajer terhadap risiko, bola, dan ruang: apakah tim mengendalikan pertandingan lewat bola (Possession), lewat tekanan (Pressing), atau lewat ruang (Transition).',
    explanationEn:
      'A tactical philosophy defines how a club treats risk, ball, and space: dominating via possession, pressing intensity, or vertical space.',
    mechanismId:
      'Memilih filosofi yang selaras dengan atribut skuad dan profil staf pelatih mempercepat peningkatan Tactical Familiarity dan kohesi.',
    mechanismEn:
      'Aligning philosophy with squad attributes and coaching staff accelerates Tactical Familiarity and team cohesion.',
    exampleId: 'Skuad dengan stamina & workRate tinggi bersinar di Gegenpressing, sementara skuad teknis ber-passing tinggi unggul di Control Possession.',
    exampleEn: 'High-stamina work-rate squads thrive in Gegenpressing; high-passing technical squads excel in Control Possession.',
    prosId: ['Mempermudah rekrutmen pemain dan penentuan sesi latihan', 'Membangun identitas jangka panjang klub'],
    prosEn: ['Guides recruitment targets and weekly training focus', 'Builds enduring club identity'],
    consId: ['Dogmatisme tanpa Plan B membuat tim kesulitan saat lawan menemukan penawar taktik'],
    consEn: ['Dogmatism without a Plan B leaves you stuck when opponents adapt'],
    gameplayConnectionId:
      'Buka tab Tactical Systems untuk membandingkan kecocokan skuad Anda terhadap seluruh filosofi dan simpan Plan B di Tactical Profiles.',
    gameplayConnectionEn:
      'Compare squad compatibility across philosophies in Tactical Systems and store counter-plans in Tactical Profiles.',
    linkedDrill: 'POSITIONAL_ROTATIONS',
    diagram: {
      zones: [
        { x: 10, y: 60, w: 36, h: 24, tone: 'EMERALD', label: 'Control' },
        { x: 54, y: 60, w: 36, h: 24, tone: 'RED', label: 'Press' },
        { x: 32, y: 26, w: 36, h: 24, tone: 'SKY', label: 'Counter' },
      ],
      nodes: [
        { x: 28, y: 72, label: 'POS', team: 'HOME' },
        { x: 72, y: 72, label: 'GEG', team: 'HOME', highlight: true },
        { x: 50, y: 38, label: 'CNT', team: 'HOME' },
      ],
      arrows: [],
    },
  },
  {
    id: 'tactical_problem_solving',
    category: 'HISTORY_PROBLEM_SOLVING',
    titleId: 'Pemecahan Masalah Taktik (Tactical Problem-Solving)',
    titleEn: 'Tactical Problem-Solving',
    subtitleId: 'Kerangka membaca masalah di lapangan dan melakukan koreksi in-match tanpa panik',
    subtitleEn: 'Structured framework for diagnosing match problems and making calm in-match adjustments',
    explanationId:
      'Ketika tim tertekan atau buntu, jangan mengganti seluruh formasi secara acak. Identifikasi masalah spesifik dari data: apakah build-up macet, rest-defense bocor, pressing dilewati, atau striker terisolasi.',
    explanationEn:
      'When struggling in a match, avoid random overhauls. Pinpoint the exact failure from data: stalled build-up, porous rest-defense, bypassed press, or isolated striker.',
    mechanismId:
      'Terapkan koreksi presisi 1–2 variabel terlebih dahulu: misal lawan menekan 2 striker ke 2 CB Anda → ubah Build-Up ke BackThree atau turunkan DM sebagai Half-Back.',
    mechanismEn:
      'Apply surgical 1–2 lever fixes first: e.g., if opponent presses 2v2 on your CBs, switch Build-Up to BackThree or drop a DM as Half-Back.',
    exampleId: 'Kalah xG karena sering kebobolan di belakang bek sayap → ubah 1 Wing-Back menjadi Inverted Full-Back & turunkan Defensive Line ke Standard.',
    exampleEn: 'Conceding behind full-backs → switch one Wing-Back to Inverted Full-Back and drop Defensive Line to Standard.',
    prosId: ['Menjaga Tactical Familiarity tetap tinggi saat penyesuaian in-match', 'Mengubah jalannya laga berdasarkan bukti aktual'],
    prosEn: ['Preserves Tactical Familiarity during live adjustments', 'Turns matches around using real evidence'],
    consId: ['Perubahan terlalu ekstrem sekaligus dapat menurunkan kohesi pemain di sisa pertandingan'],
    consEn: ['Wholesale panic changes hurt cohesion and cause marking confusion'],
    gameplayConnectionId:
      'Gunakan Match Analysis + Tactical Diagnosis + Tactical AI Advisor untuk membaca bukti masalah dan eksekusi perbaikan langsung di In-Match Tactical Panel.',
    gameplayConnectionEn:
      'Combine Match Analysis, Tactical Diagnosis, and Tactical AI Advisor to diagnose issues and adjust cleanly in the In-Match Tactical Panel.',
    linkedDrill: 'TRANSITION_REACTIONS',
    diagram: {
      zones: [{ x: 24, y: 20, w: 52, h: 24, tone: 'AMBER', label: 'Fix 2v2 Press → 3v2' }],
      nodes: [
        { x: 26, y: 28, label: 'CB', team: 'HOME' },
        { x: 50, y: 28, label: 'HB', team: 'HOME', highlight: true },
        { x: 74, y: 28, label: 'CB', team: 'HOME' },
        { x: 38, y: 40, label: 'ST', team: 'AWAY' },
        { x: 62, y: 40, label: 'ST', team: 'AWAY' },
      ],
      arrows: [{ fromX: 50, fromY: 46, toX: 50, toY: 28, kind: 'RUN' }],
    },
  },
];
