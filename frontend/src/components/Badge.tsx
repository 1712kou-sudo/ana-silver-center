type BadgeVariant = 'green' | 'yellow' | 'orange' | 'red' | 'gray' | 'blue';

const VARIANT_CLASS: Record<BadgeVariant, string> = {
  green: 'bg-green-100 text-green-800',
  yellow: 'bg-yellow-100 text-yellow-800',
  orange: 'bg-orange-100 text-orange-800',
  red: 'bg-red-100 text-red-800',
  gray: 'bg-gray-100 text-gray-600',
  blue: 'bg-blue-100 text-blue-800',
};

export function Badge({ label, variant }: { label: string; variant: BadgeVariant }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${VARIANT_CLASS[variant]}`}>
      {label}
    </span>
  );
}

export function ContractFitBadge({ value }: { value: '適合' | '要検討' | '不適合' }) {
  const variant: BadgeVariant = value === '適合' ? 'green' : value === '要検討' ? 'yellow' : 'red';
  return <Badge label={value} variant={variant} />;
}

export function SafetyRiskBadge({ value }: { value: '低' | '中' | '高' }) {
  const variant: BadgeVariant = value === '低' ? 'green' : value === '中' ? 'orange' : 'red';
  return <Badge label={value} variant={variant} />;
}

export function FulfillmentBadge({ value }: { value: '高' | '中' | '低' | '判定不可' }) {
  const variant: BadgeVariant = value === '高' ? 'green' : value === '中' ? 'yellow' : value === '低' ? 'red' : 'gray';
  return <Badge label={value} variant={variant} />;
}
