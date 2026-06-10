import React, { useState } from 'react';
import MainMenu        from './screens/MainMenu';
import CampaignSelect  from './screens/CampaignSelect';
import GameOver        from './screens/GameOver';
import LevelComplete   from './screens/LevelComplete';
import HeroCampaign    from './game/HeroCampaign';
import VillainCampaign from './game/VillainCampaign';

type Screen = 'menu' | 'campaign-select' | 'hero' | 'villain' | 'game-over' | 'level-complete';

export default function App(): React.ReactElement {
  const [screen,    setScreen]    = useState<Screen>('menu');
  const [score,     setScore]     = useState(0);
  const [heroLevel, setHeroLevel] = useState(1);

  if (screen === 'menu') {
    return <MainMenu onStart={() => setScreen('campaign-select')} />;
  }

  if (screen === 'campaign-select') {
    return (
      <CampaignSelect
        onSelect={c => setScreen(c === 'hero' ? 'hero' : 'villain')}
        onBack={() => setScreen('menu')}
      />
    );
  }

  if (screen === 'hero') {
    return (
      <HeroCampaign
        level={heroLevel}
        onComplete={s => { setScore(s); setScreen('level-complete'); }}
        onGameOver={s => { setScore(s); setScreen('game-over'); }}
      />
    );
  }

  if (screen === 'villain') {
    return (
      <VillainCampaign
        level={1}
        onComplete={() => setScreen('menu')}
        onGameOver={() => setScreen('menu')}
      />
    );
  }

  if (screen === 'game-over') {
    return (
      <GameOver
        score={score}
        onRestart={() => { setHeroLevel(1); setScreen('campaign-select'); }}
      />
    );
  }

  if (screen === 'level-complete') {
    return (
      <LevelComplete
        level={heroLevel}
        score={score}
        onNext={() => { setHeroLevel(1); setScreen('menu'); }}
      />
    );
  }

  return <MainMenu onStart={() => setScreen('campaign-select')} />;
}
