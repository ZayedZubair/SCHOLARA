import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

export const CHART_FONT_FAMILY = '"Plus Jakarta Sans", system-ui, sans-serif';

export const CHART_COLORS = {
  mint: '#A7E8D2',
  mintSoft: 'rgba(167, 232, 210, 0.16)',
  slateBlue: '#6B8AB8',
  slateMuted: '#4A5568',
  amber: '#D9A760',
  rose: '#D97B86',
  grid: 'rgba(48, 54, 64, 0.65)',
  tick: '#A5AAB4',
  tooltipBg: '#191D25',
  tooltipBorder: '#303640',
  textPrimary: '#F5F5F5',
};

export const DEPARTMENT_PALETTE = [
  '#A7E8D2',
  '#6B8AB8',
  '#8FA99B',
  '#D9A760',
  '#7E8799',
  '#C48E96',
];
