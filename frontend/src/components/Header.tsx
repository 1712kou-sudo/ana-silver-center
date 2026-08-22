import { Link, useLocation } from 'react-router-dom';

const NAV = [
  { to: '/', label: '依頼入力' },
  { to: '/map', label: '未充足マップ' },
  { to: '/dashboard', label: 'ダッシュボード' },
];

export function Header() {
  const { pathname } = useLocation();
  return (
    <header className="bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-bold text-lg text-indigo-700">ANA</span>
          <span className="text-sm text-gray-600">シルバー人材センター「穴づくり」支援ツール</span>
        </div>
        <nav className="flex gap-4">
          {NAV.map(n => (
            <Link
              key={n.to}
              to={n.to}
              className={`text-sm px-3 py-1 rounded ${pathname === n.to ? 'bg-indigo-100 text-indigo-700 font-medium' : 'text-gray-600 hover:text-indigo-600'}`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="bg-amber-50 border-t border-amber-200 px-4 py-1.5 text-xs text-amber-800">
        ※ AI判定は参考情報です。最終判断は事務局が行ってください。請負適合判定は法的助言ではありません。
      </div>
    </header>
  );
}
