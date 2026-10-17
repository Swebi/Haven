import type { IconProps } from '@phosphor-icons/react';
import { CustomIcon } from './CustomIcon';

export function TollGate(props: IconProps) {
  return (
    <CustomIcon {...props}>
      <path d="M2.5 20.5h19M3.5 20.5v-12h5v12M2.5 8.5h7" />
      <path d="M8.5 11h12v3h-12zM12.5 11v3M16.5 11v3" />
    </CustomIcon>
  );
}
