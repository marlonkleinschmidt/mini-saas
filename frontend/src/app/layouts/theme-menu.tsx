import { Monitor, Moon, Sun } from 'lucide-react';

import { Dropdown, IconButton } from '../../components/ui';
import { useTheme, type ThemePreference } from '../../lib/theme';

const SYSTEM = { value: 'system', label: 'Sistema', icon: Monitor } as const;
const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  SYSTEM,
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
];

/** §21.2 / RF-31 — seletor de tema (Sistema / Claro / Escuro) das topbars e do cabeçalho público. */
export function ThemeMenu() {
  const { preference, setPreference } = useTheme();
  const current = OPTIONS.find((option) => option.value === preference) ?? SYSTEM;
  const CurrentIcon = current.icon;

  return (
    <Dropdown
      label='Tema'
      className='min-w-44'
      items={OPTIONS.map(({ value, label, icon: Icon }) => ({
        label,
        icon: <Icon />,
        checked: value === preference,
        onSelect: () => setPreference(value),
      }))}
      trigger={(props) => (
        <IconButton {...props} label={`Tema: ${current.label}`}>
          <CurrentIcon />
        </IconButton>
      )}
    />
  );
}
