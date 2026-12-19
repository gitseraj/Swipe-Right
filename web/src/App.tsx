import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { api } from './api';
import Building from './components/Building';
import Landing from './components/Landing';
import ProfileReveal from './components/ProfileReveal';
import SwipeScreen from './components/SwipeScreen';
import Wrapped from './components/Wrapped';
import { resetAll, usePersisted } from './lib';
import type { Persona, Swipe } from './types';

type Stage = 'landing' | 'building' | 'profile' | 'swipe' | 'wrapped';

export default function App() {
  const [persona, setPersona] = usePersisted<Persona | null>('persona', null);
  const [swipes, setSwipes] = usePersisted<Swipe[]>('swipes', []);
  const [week, setWeek] = usePersisted<number>('week', 1);
  const [stage, setStage] = useState<Stage>(persona ? 'swipe' : 'landing');
  const [error, setError] = useState<string | null>(null);
  const [wrappedSwipes, setWrappedSwipes] = useState<Swipe[]>([]);

  async function start(load: () => Promise<Persona>) {
    setError(null);
    setStage('building');
    const minDelay = new Promise((r) => setTimeout(r, 3800)); // let the loading show breathe
    try {
      const [p] = await Promise.all([load(), minDelay]);
      setPersona(p);
      setSwipes([]);
      setWeek(1);
      setStage('profile');
    } catch (e) {
      setError((e as Error).message);
      setStage('landing');
    }
  }

  function restart() {
    resetAll();
    setPersona(null);
    setSwipes([]);
    setWeek(1);
    setStage('landing');
  }

  return (
    <div className="grain relative h-full w-full overflow-hidden">
      <div className="aurora">
        <span />
        <span />
        <span />
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={stage}
          className="relative z-10 h-full w-full"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.35 }}
        >
          {stage === 'landing' && (
            <Landing error={error} onFile={(f) => start(() => api.uploadResume(f))} onDemo={() => start(api.demo)} />
          )}
          {stage === 'building' && <Building />}
          {stage === 'profile' && persona && <ProfileReveal persona={persona} onContinue={() => setStage('swipe')} />}
          {stage === 'swipe' && persona && (
            <SwipeScreen
              persona={persona}
              week={week}
              swipes={swipes}
              setSwipes={setSwipes}
              onWrap={(weekSwipes) => {
                setWrappedSwipes(weekSwipes);
                setStage('wrapped');
              }}
              onShowProfile={() => setStage('profile')}
              onRestart={restart}
            />
          )}
          {stage === 'wrapped' && persona && (
            <Wrapped
              persona={persona}
              week={week}
              swipes={wrappedSwipes}
              onDone={() => {
                setWeek(week + 1);
                setStage('swipe');
              }}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
