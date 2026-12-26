export const puzzleThemes = {
  mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', mateIn3: 'Mate in 3', backRankMate: 'Back-rank mate',
  fork: 'Fork', pin: 'Pin', skewer: 'Skewer', discoveredAttack: 'Discovered attack',
  deflection: 'Deflection', queenSacrifice: 'Queen sacrifice', endgame: 'Endgame',
} as const
export type PuzzleTheme = keyof typeof puzzleThemes

export interface Puzzle {
  /** Lichess puzzle ID: https://lichess.org/training/<id> */
  id: string
  rating: number
  /** Position with the solver to move. */
  fen: string
  /** The opponent's move that led here, as from-square and to-square. */
  last: string
  /** Solver and opponent moves in SAN, alternating and starting with the solver. */
  solution: string[]
  /** The first theme is the main one. */
  themes: PuzzleTheme[]
}

const line = (id: string, rating: number, fen: string, last: string, solution: string, ...themes: PuzzleTheme[]): Puzzle =>
  ({ id, rating, fen, last, solution: solution.split(' '), themes })

// Curated from the Lichess puzzle database (https://database.lichess.org/#puzzles), released under CC0.
// Ordered by rating. puzzles.test.ts replays every line.
export const puzzles: Puzzle[] = [
  line('17TnK', 626, 'r2qkb1r/1p2pppp/pn3n2/1N1P4/Q1PP4/8/5PPP/R1B1K1NR w KQkq - 3 11', 'd7b6', 'Nc7#', 'mateIn1'),
  line('0NZNb', 651, '8/r4kpp/2n1pp2/2NP4/3P4/1R6/5PPP/6K1 b - - 0 29', 'e4d5', 'Ra1+ Rb1 Rxb1#', 'backRankMate', 'mateIn2', 'endgame'),
  line('1FvEo', 673, '4R3/8/5pk1/5p1p/5P2/6r1/6P1/6K1 w - - 0 54', 'c3g3', 'Rg8+ Kh6 Rxg3', 'endgame', 'skewer'),
  line('1SB3q', 681, '8/5pkp/6p1/p1R5/1p3b2/7P/PP4P1/6K1 b - - 2 36', 'c6c5', 'Be3+ Kf1 Bxc5', 'fork', 'endgame'),
  line('2Catt', 685, 'r1bk1r2/p1pp2R1/1pn1p1Bp/8/1QPP3p/K1P2P1q/P7/3R4 w - - 2 22', 'b8c6', 'Qxf8#', 'mateIn1'),
  line('078kF', 697, 'r7/5ppp/8/1pk5/2b5/5P2/PK1R2PP/2R5 b - - 3 32', 'a1b2', 'Rxa2+ Kb1 Rxd2', 'skewer', 'endgame'),
  line('0NTOl', 751, '4r1k1/4rq1p/p1p3p1/1bPp4/1P3Q2/2P4P/3R1PPB/R5K1 b - - 0 31', 'h6f4', 'Re1+ Rxe1 Rxe1#', 'backRankMate', 'mateIn2'),
  line('13YPA', 770, 'r4rk1/2q3p1/p3pPb1/2Pp3p/6n1/1P6/PBPN2PP/R3QRK1 b - - 0 18', 'e5f6', 'Qxh2#', 'mateIn1'),
  line('1YFnv', 773, '1rb4k/pp4pP/2pp1qQ1/6b1/2PP4/P4p2/1P3PP1/3K1B1R w - - 1 25', 'g8h8', 'Qe8+ Qf8 Qxf8#', 'mateIn2'),
  line('2Cod3', 794, '1r3rk1/pbqn1ppp/8/2bpp3/1P6/P2P1NP1/2Q1PPBP/R1B2RK1 b - - 0 14', 'b2b4', 'Bxf2+ Kxf2 Qxc2', 'discoveredAttack'),
  line('1UnbO', 823, '8/8/8/4ppk1/1K1n4/1p4P1/8/4Q3 b - - 5 63', 'c3b4', 'Nc2+ Kxb3 Nxe1', 'fork', 'endgame'),
  line('0T4nK', 887, '8/8/1p1p2k1/1P1P2pp/5K1P/5P2/8/8 w - - 0 41', 'f6g5', 'hxg5 h4 Kg4 h3 Kxh3', 'endgame'),
  line('0Q033', 892, 'Q2R4/2p1rpk1/2p5/2q5/2P1p1np/P3P3/1P3PP1/6K1 w - - 0 34', 'f6g4', 'Rg8+ Kf6 Rxg4', 'skewer', 'endgame'),
  line('0Jtd7', 923, 'r1k4r/pp3Q1p/2b1p3/5p2/2p5/P3P1B1/4q2P/b4RK1 w - - 4 27', 'd7c8', 'Qc7#', 'mateIn1'),
  line('1p7lY', 928, '7k/2R2Qpp/5p2/1p6/3P4/2P4P/PP1q1PPK/4r3 b - - 3 30', 'g1h2', 'Qf4+ g3 Qxf2#', 'mateIn2', 'endgame'),
  line('2KdkJ', 934, 'r5k1/2R3pp/p7/P2q3r/2b1Qp2/2b2N2/2P3PP/4R2K w - - 3 32', 'c5d5', 'Qe8+ Rxe8 Rxe8#', 'queenSacrifice', 'mateIn2'),
  line('1wbja', 936, '8/8/p5p1/1p4k1/1P5r/P3R1KP/8/8 w - - 0 47', 'f5g5', 'Re5+ Kf6 Kxh4 Kxe5 Kg5', 'deflection', 'endgame'),
  line('27OAP', 937, '4Rr1k/5Qpp/p7/2qB1p2/p7/5P2/6PP/7K b - - 4 30', 'e1e8', 'Qc1+ Re1 Qxe1#', 'backRankMate', 'mateIn2', 'endgame'),
  line('0GvVQ', 969, '3r2k1/pp2npp1/3P3p/4p3/1P6/1r4P1/6KP/3RR3 w - - 0 33', 'g6e7', 'dxe7 Re8 Rd8 f6 Rxe8+', 'pin', 'endgame'),
  line('12Kol', 1003, 'B1bq1rk1/p3np1p/1p2p1pB/2ppb3/3n4/2NP2P1/PPPQNP1P/R4RK1 b - - 1 12', 'e3h6', 'Nf3+ Kg2 Nxd2', 'fork'),
  line('1kyyf', 1007, 'r1b4r/pp2kp2/2p1p1p1/2P3p1/1PR1Nn1P/P3q3/4B3/3QK2R w K - 0 22', 'h6g5', 'Qd6+ Ke8 Nf6#', 'mateIn2'),
  line('1zRft', 1007, 'r1b2k1r/pp1p2p1/1b1P1q1p/n3N1p1/8/2NQ4/PP3PPP/R1B1R1K1 b - - 1 16', 'f3e5', 'Qxf2+ Kh1 Qxe1+ Qf1+ Qxf1#', 'mateIn3', 'fork'),
  line('1DNsJ', 1041, 'r4rk1/p1p2pp1/2p4p/3b4/8/2qB1Q2/P1P2PPP/R4RK1 w - - 4 16', 'e6d5', 'Bh7+ Kxh7 Qxc3', 'discoveredAttack'),
  line('0r2vA', 1043, '1R6/8/8/8/P3p3/1rk5/8/3K4 w - - 0 60', 'b2b3', 'Rxb3+ Kxb3 a5', 'endgame'),
  line('2DsqH', 1044, 'r1b2rk1/pp4pp/2n2q2/6N1/PP2QB2/8/4KPPP/b4B1R w - - 3 17', 'b8c6', 'Qxh7#', 'mateIn1'),
  line('23sDC', 1067, 'rn3rk1/p4p2/1p2p1p1/3p4/3Pn3/1NP1P2R/PP3P2/2K4R w - - 0 22', 'g7g6', 'Rh8+ Kg7 R1h7+ Kf6 Rxf8', 'deflection'),
  line('1b6YG', 1085, '6k1/2QP2pp/p7/1p2p3/3rN3/5P2/P2q2PP/2R4K b - - 2 36', 'g3e4', 'Qd1+ Rxd1 Rxd1#', 'backRankMate', 'mateIn2', 'queenSacrifice', 'endgame'),
  line('0k58d', 1140, '5r1k/pp4pp/8/3pQq2/P2P4/1PP5/6PP/4R1K1 b - - 5 29', 'e3e5', 'Qf2+ Kh1 Qf1+ Rxf1 Rxf1#', 'queenSacrifice', 'mateIn3', 'backRankMate', 'endgame'),
  line('0IE5U', 1142, '8/2RPk3/6p1/5p1p/1pK4P/1P4r1/6P1/8 b - - 2 42', 'd4c4', 'Rc3+ Kxb4 Rxc7 d8=Q+ Kxd8', 'skewer', 'endgame'),
  line('1oq9P', 1162, '1r1qk2r/1p1b2p1/p2p1b1p/3Bp3/2NpPp2/P2P3P/1PP1QPP1/R3K2R w KQk - 4 16', 'c8d7', 'Qh5+ g6 Qxg6+ Ke7 Qf7#', 'mateIn3'),
  line('134eC', 1169, '2r1r1k1/p6p/bp4pP/3q4/P1n3N1/4N3/4QPP1/2R3K1 w - - 0 29', 'f7d5', 'Nf6+ Kf7 Nfxd5', 'fork'),
  line('1tZVN', 1177, '8/3B4/1B6/4k3/4pnp1/5n2/5P2/3K4 w - - 24 62', 'd6e5', 'Bc7+ Kd4 Bxf4', 'deflection', 'skewer', 'endgame'),
  line('1HcuU', 1187, 'r5rk/p1R3pp/4p3/8/3P1N2/6QP/Pn3PPK/4q3 w - - 0 29', 'b1e1', 'Ng6+ hxg6 Qh4#', 'mateIn2'),
  line('20edc', 1190, '4r1k1/7p/1p1p4/p2P2nq/4nQ2/PP4P1/4B3/4RRK1 b - - 6 33', 'c4e2', 'Nh3+ Kh2 Nxf4+ Bxh5 Nxh5', 'discoveredAttack', 'fork'),
  line('0FAkv', 1193, 'rnb2r1k/ppRpNnpp/1b6/4P1N1/8/8/Pq1BK1PP/5B1R w - - 0 16', 'h6f7', 'Nxf7+ Rxf7 Rxc8+ Bd8 Rxd8+ Rf8 Rxf8#', 'backRankMate'),
  line('0LmpF', 1195, '3r2k1/p4pp1/1p5p/4p3/1P1q4/P4QP1/3R2BP/R6K b - - 0 28', 'd1d2', 'Qxa1+ Bf1 Rxd2 Qa8+ Kh7', 'pin', 'discoveredAttack', 'endgame'),
  line('03Xd6', 1207, 'r1b1r3/ppp5/3pk3/4npB1/8/2N4Q/Pq4PK/5R2 w - - 0 29', 'f7f5', 'Qxf5#', 'mateIn1'),
  line('2EBqD', 1256, '8/8/P7/7p/6p1/6P1/5k1K/8 b - - 2 57', 'h1h2', 'h4 gxh4 g3+ Kh3 g2', 'endgame'),
  line('2Aa41', 1265, 'r5rk/ppb2ppp/1np2p2/5P1Q/5PR1/3Bq2P/PPP5/R6K w - - 0 21', 'f2e3', 'Qxh7+ Kxh7 Rh4#', 'queenSacrifice', 'mateIn2'),
  line('0iVzE', 1308, '2Rr2k1/pQ1r2p1/4p2p/5pq1/5n2/4N3/PP3PPP/5RK1 w - - 3 23', 'd4d7', 'Qxd7 Rxc8 Qxc8+', 'pin'),
  line('0uvx3', 1315, '5rk1/7p/6pP/p5r1/P4R2/2P2K2/8/5R2 b - - 0 34', 'c4f4', 'Rxf4+ Kxf4 Rf5+ Kg4 Rxf1', 'skewer', 'endgame'),
  line('1drtn', 1322, '2k2r1r/ppp2Qpp/2nb4/8/8/2P1BP2/PP2qP1P/R4RK1 w - - 3 15', 'd8f8', 'Qe6+ Kb8 Bxa7+ Kxa7 Qxe2', 'discoveredAttack'),
  line('0uPqG', 1329, 'r4bk1/p1p1nr1n/2Pp4/PP1Np3/2N1Pp1p/5Ppq/4B2R/R2Q2BK b - - 1 27', 'f2h2', 'g2#', 'mateIn1'),
  line('1N5cJ', 1387, '1r6/6p1/2R4p/4N3/1b2P3/1p4P1/pk2K2P/8 w - - 0 45', 'a3a2', 'Nd3+ Ka3 Ra6+ Ba5 Rxa5#', 'mateIn3', 'endgame'),
  line('1A1F4', 1390, '3r3k/5pp1/p3pn2/1p1q2N1/7P/4P1Q1/PP3PP1/1K5R b - - 1 24', 'f3g5', 'Qd3+ Ka1 Qd1+ Rxd1 Rxd1#', 'backRankMate', 'mateIn3', 'queenSacrifice', 'endgame'),
  line('1xhUU', 1406, '2r4r/p1p4k/1pQpP2p/6p1/5p2/8/P1P3PP/6K1 w - - 1 26', 'g6h7', 'Qd7+ Kg6 Qf7#', 'mateIn2', 'endgame'),
  line('18V9o', 1412, '2rq2n1/p2n1rpk/1p5p/5P2/3P4/2P1PNQ1/PP3P1P/2K3R1 w - - 7 23', 'f6g8', 'Qg6+ Kh8 Qxf7', 'fork'),
  line('0uans', 1422, 'rn3rk1/ppp2ppp/5n2/3q4/P5P1/2P1bNP1/1P2PP2/R1BQKB1R b KQ - 2 13', 'd2f3', 'Bxf2+ Kxf2 Qxd1', 'deflection'),
  line('0lcJc', 1439, 'r4rk1/pp4p1/4p1QR/1b2P3/8/2B5/PP3qPP/6RK b - - 0 23', 'h3h6', 'Qxg1+ Kxg1 Rf1#', 'queenSacrifice', 'mateIn2'),
  line('0MLAj', 1455, '8/4k3/4p1p1/4K1PP/8/8/8/8 b - - 0 64', 'h4h5', 'gxh5 g6 h4 g7 Kf7 g8=R Kxg8', 'endgame'),
  line('26jgA', 1480, '4k1r1/p4p2/2p1p3/3pPpP1/3P1P2/3Q4/Pq6/5RK1 w - - 0 28', 'b6b2', 'Rb1 Qxa2 Rb8+ Kd7 Rxg8', 'skewer', 'endgame'),
  line('0Svc3', 1499, '2r4k/6p1/p6p/1p1r4/8/4QP2/P2q1P1P/2R3K1 w - - 0 27', 'f8c8', 'Rxc8+ Rd8 Qxd2', 'pin', 'endgame'),
  line('0aOi9', 1505, 'r1bq1r2/pp3ppk/2n1p3/6b1/5P1P/2p5/PP4P1/R1BQK2R w KQ - 0 14', 'f6g5', 'hxg5+ Kg8 Qh5', 'discoveredAttack'),
  line('0BNak', 1526, 'r1b1k1nr/bpp2ppp/3p1q2/p2PN3/2P5/P1N4P/1P3PP1/R1BQKB1R b KQkq - 0 10', 'f3e5', 'Qxf2#', 'mateIn1'),
  line('1RGJw', 1544, 'r3qr1k/ppp1N1pp/3n4/5p2/1P6/3Q3R/P1P3PP/5R1K w - - 0 27', 'f6f5', 'Rxh7+ Kxh7 Qh3+ Qh5 Qxh5#', 'mateIn3'),
  line('1HXGs', 1557, '5r1k/4Np1q/1Q6/7R/P4B2/1b4P1/5PK1/b2q4 w - - 1 43', 'c2h7', 'Rxh7+ Kxh7 Qh6#', 'mateIn2'),
  line('1vMie', 1594, '2r5/1k5p/4ppp1/P1Rp4/5P1P/5K2/8/8 w - - 2 53', 'e8c8', 'a6+ Kb8 a7+ Kxa7 Rxc8', 'deflection', 'endgame'),
  line('2EDpL', 1598, '3rr1k1/1p3ppp/8/2PB2N1/p1P2Q2/P3n1PP/1b1q1P1K/7R w - - 7 31', 'e1d2', 'Qxf7+ Kh8 Qg8+ Rxg8 Nf7#', 'queenSacrifice', 'mateIn3'),
  line('1SsBG', 1611, 'r5k1/5p2/7p/2R2p2/3P1P2/PqQ5/5PPP/1rR3K1 b - - 2 30', 'd5c5', 'Qd1+ Rxd1 Rxd1+ Qe1 Rxe1#', 'backRankMate', 'mateIn3', 'queenSacrifice', 'endgame'),
  line('1ig4G', 1613, '5r1k/p1p2Qp1/1p1q4/8/5N1P/2P5/PP3PPK/8 w - - 9 37', 'd8f8', 'Qxf8+ Qxf8 Ng6+ Kg8 Nxf8', 'fork', 'queenSacrifice', 'endgame'),
  line('1FZT6', 1655, 'r4k2/1p3pb1/p2p1q1n/4n2p/2RB3P/3B1P2/PP1Q4/1K2R3 b - - 7 25', 'b6d4', 'Nxc4 Bxc4 Qxd4 Qxd4 Bxd4', 'discoveredAttack', 'queenSacrifice'),
  line('0fMlb', 1670, '2k5/QRp3pp/2Bb1p2/3p1q2/3P4/2P4P/P1b2PP1/2B1rNK1 b - - 0 22', 'a4a7', 'Rxf1+ Kxf1 Qd3+ Ke1 Qd1#', 'mateIn3'),
  line('1tJ9K', 1675, '1k2r1BQ/1pp4p/1pnp4/8/5q2/1PP5/P2R3P/R1K5 b - - 0 28', 'b2b3', 'Re1+ Kc2 Rxa1', 'skewer'),
  line('0FxIr', 1689, '8/8/4k2p/p7/P1pp1P2/5K1P/2P5/8 w - - 3 44', 'd5e6', 'Ke4 d3 cxd3 c3 Ke3', 'endgame'),
  line('1YABf', 1694, 'r2kn1nr/pppq2b1/6Qp/4P3/5R1P/2N5/PPP3P1/R5K1 w - - 1 18', 'f6e8', 'Rd1 Qxd1+ Nxd1', 'pin'),
  line('05Sv2', 1710, '4Qq1k/1p4p1/p1p2r1p/6b1/3P4/1BP5/P5PP/4R1K1 b - - 13 35', 'e4e8', 'Rf1+ Rxf1 Qxe8', 'deflection', 'endgame'),
  line('00rw0', 1767, 'r2q3k/5P2/2n3Bp/3p2pP/pp1b2Q1/6B1/1PP5/6K1 w - - 0 40', 'g7d4', 'Qxd4+ Nxd4 Be5+ Qf6 Bxf6#', 'queenSacrifice', 'mateIn3', 'fork'),
  line('0gvgf', 1819, '8/5p1k/p5p1/8/6K1/P2q2Q1/1P5P/8 b - - 0 41', 'h3g4', 'Qf5+ Kh4 Qh5#', 'mateIn2', 'endgame'),
  line('0Hk7S', 1849, '1r1r3k/q3Npp1/3Qb2p/8/8/P2B2P1/1PP5/1K5R w - - 0 36', 'h7h6', 'Rxh6+ gxh6 Qe5+ f6 Qxf6#', 'mateIn3'),
  line('1I3x9', 1866, '1r3rk1/p5p1/2n5/1pp1p2R/7Q/2PP1qP1/PP5P/R5K1 w - - 7 32', 'd5f3', 'Rh8+ Kf7 Rxf8+ Rxf8 Rf1', 'pin'),
  line('1ag85', 1870, 'r3kb1r/pppqp1pp/4Nn2/3n1p2/4p3/2N5/PPP2PPP/R1BQK2R w KQkq - 0 10', 'b4d5', 'Nxd5 Nxd5 Qxd5 Qxd5 Nxc7+ Kf7 Nxd5', 'fork', 'deflection', 'queenSacrifice'),
  line('0Ozbu', 1905, '2rr3k/1b3p1p/p1q1pNp1/4B3/8/1B2R3/PP4PP/R5K1 w - - 1 27', 'c7c6', 'Nd5+ Kg8 Ne7+ Kf8 Nxc6', 'discoveredAttack', 'fork'),
  line('1g6ER', 1907, '8/p7/1p2k3/P1p3p1/1PP1Kp1p/5P1P/6P1/8 w - - 0 39', 'c6c5', 'axb6 axb6 b5 Kf6 Kd5', 'endgame'),
  line('1XpoJ', 1915, '3r1k2/8/2b5/R3p3/1p2P3/3BR3/PPP2r2/1K6 b - - 0 36', 'e1e3', 'Rf1+ Bxf1 Rd1#', 'backRankMate', 'mateIn2', 'endgame'),
  line('0pbrW', 1937, '2Q5/4p3/3p1k2/p3rqp1/1p6/1P6/PKP5/3R4 w - - 4 35', 'e6f6', 'Rf1 Qxf1 Qf8+ Kg6 Qxf1', 'skewer', 'pin', 'endgame'),
  line('1dYKd', 1955, '3b4/1p1r2p1/2k1p1Pp/1RP2p1P/1RKP1P2/7r/3N4/8 b - - 14 45', 'd3c4', 'Rxd4+ Kxd4 Bf6+ Kc4 Rc3#', 'mateIn3', 'endgame'),
  line('126Bs', 1983, 'r7/pppn2k1/1n1p2pp/3P2r1/2P2p1q/1P1BQ1N1/P4P1P/R4R1K w - - 0 23', 'e5f4', 'Qe7+ Kh8 Bxg6 Rxg6 Qxh4', 'deflection'),
  line('0RCJD', 2008, '2r1k2r/pq1bpp1p/1p1p1np1/1B2n3/1BQ4P/2R2N2/P1P2PP1/4K2R w Kk - 0 18', 'c6e5', 'Qxc8+ Qxc8 Rxc8#', 'mateIn2', 'pin', 'queenSacrifice'),
  line('1Jf8O', 2011, 'r3bk1r/1ppqn1pp/p2bQp2/8/3n3N/1BN4P/PP3PP1/R1B1R1K1 w - - 0 19', 'c6d4', 'Qxf6+ gxf6 Bh6#', 'queenSacrifice', 'mateIn2'),
  line('1W56a', 2128, '3r3k/1p2R1pp/2p3r1/7q/5p2/P1P2P1P/1P3Q1K/6R1 b - - 2 30', 'a7f2', 'Rxg1 Kxg1 Qg5+ Kh1 Qxe7', 'fork', 'endgame'),
  line('0pmFL', 2131, '2kr4/2q2p2/2p1p1p1/1p6/5Q1p/1P5P/1PP2PPK/R7 w - - 1 33', 'b7c7', 'Ra8+ Kd7 Ra7 Qxa7 Qxf7+ Kc8 Qxa7', 'skewer', 'pin', 'endgame'),
  line('1XSyM', 2146, 'b2r4/P3k3/R7/1p2K3/1Pp2P2/4R3/8/8 b - - 0 68', 'e2e3', 'Rd5+ Ke4 Rd3+ Kf5+ Rxe3', 'discoveredAttack', 'deflection', 'endgame'),
  line('0nart', 2148, '1r3rk1/p2p3p/2p1p3/2PnPpp1/q4P2/P2Q1K2/4N1PP/1RB4R b - - 1 24', 'g3e2', 'Qe4+ Qxe4 fxe4+ Kxe4 Rxb1', 'pin', 'queenSacrifice'),
  line('0YT3B', 2155, '8/5p2/4p1kp/3pP1p1/p1rR1PP1/P3PKP1/8/8 w - - 4 38', 'g7g6', 'Rxc4 dxc4 Ke4', 'endgame'),
  line('2GrPG', 2195, '2r3k1/pp2b1pp/2n3b1/8/3PNrP1/2PB3P/PPKN4/5RR1 b - - 5 23', 'a1f1', 'Nb4+ Kd1 Nxd3 Rxf4 Nxf4', 'deflection', 'pin'),
  line('0PhdF', 2199, '5r1k/pp3pp1/2p1p2p/4q3/5Q1R/3P2RP/5PPK/4r3 w - - 14 35', 'c3e5', 'Qxh6+ gxh6 Rxh6#', 'queenSacrifice', 'mateIn2', 'endgame'),
  line('2JILX', 2213, '8/p4k2/7p/4Q1pP/4B1P1/P7/1r2q3/7K w - - 4 42', 'g7f7', 'Bd5+ Kf8 Qf6+ Ke8 Bc6#', 'mateIn3', 'endgame'),
]
