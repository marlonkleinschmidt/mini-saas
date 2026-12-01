import { Button, Tooltip, type ButtonProps } from '../../../components/ui';

interface GuardedButtonProps extends ButtonProps {
  /** Motivo da indisponibilidade: o botão fica desabilitado com tooltip explicando (§21.3). */
  unavailableReason?: string | null;
}

/** `aria-disabled` (e não `disabled`) para o botão continuar focável e o tooltip ser lido. */
export function GuardedButton({
  unavailableReason,
  onClick,
  className,
  ...props
}: GuardedButtonProps) {
  if (!unavailableReason) return <Button onClick={onClick} className={className} {...props} />;
  return (
    <Tooltip content={unavailableReason}>
      <Button
        {...props}
        aria-disabled
        className={`cursor-not-allowed opacity-50 active:scale-100 ${className ?? ''}`}
      />
    </Tooltip>
  );
}
