import './RecentForm.css';

const labels = { W: '승', D: '무', L: '패' };

export default function RecentForm({ results = [] }) {
  const slots = [...Array(Math.max(0, 5 - results.length)).fill(null), ...results.slice(-5)];
  return <span className="recent-form" aria-label={slots.map(result => labels[result] || '기록 없음').join(', ') + ' (과거부터 최신순)'}>
    {slots.map((result, index) => <span key={index} className={`recent-form-mark recent-form-${labels[result] ? result.toLowerCase() : 'empty'}`} aria-hidden="true" title={labels[result] || '기록 없음'}>{labels[result] || '–'}</span>)}
  </span>;
}
