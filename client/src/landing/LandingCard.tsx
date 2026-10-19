import { CardFace } from '@/components/CardFace';
import { HavenMark } from '@/components/HavenMark';
import type { Account } from '@/lib/types';
import { SCENE } from '@/lib/motion';
import { scene } from './scene';

/**
 * A display credit card: fictional, numbered "•••• 1234", with the Haven mark where a bank's
 * logo would sit (no bank logo appears anywhere on the landing). The app's CardFace, front
 * only: its pointer parallax and hover highlight, no flip. Decorative, so hidden from
 * assistive tech and out of the tab order.
 */
const DEMO_CARD: Account = {
  id: 'haven-landing-demo',
  bank: 'haven',
  kind: 'CREDIT_CARD',
  last4: '1234',
  nickname: null,
  paymentCount: 0,
  firstPaymentDate: null,
  lastPaymentDate: null,
};

const noRename = () => Promise.resolve();

export default function LandingCard() {
  return (
    <div className="landing-card" aria-hidden="true">
      <div className="landing-card-enter" style={scene(SCENE.card.at, SCENE.card.ms)}>
        <CardFace
          account={DEMO_CARD}
          selected={false}
          active
          showcase
          radio={{ 'data-radio-key': 'landing-demo', tabIndex: -1 }}
          onRename={noRename}
          mark={
            <HavenMark size={26} strokeWidth={2.2} className="text-[var(--card-line-credit)]" />
          }
        />
      </div>
    </div>
  );
}
