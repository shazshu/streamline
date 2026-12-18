
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  obsService,
  type OBSAudioSource,
  type OBSScene,
  type OBSConnectionStatus,
  type OBSSceneItem,
} from './services/obsService';

export default function OBSTest() {
  const [address, setAddress] = useState('ws://127.0.0.1:4455');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<OBSConnectionStatus>('disconnected');
  const [message, setMessage] = useState('');
  const [scenes, setScenes] = useState<OBSScene[]>([]);
  const [currentScene, setCurrentScene] = useState('');
  const [sceneItems, setSceneItems] = useState<OBSSceneItem[]>([]);
  const [audioSources, setAudioSources] = useState<OBSAudioSource[]>([]);
  const [streamActive, setStreamActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [fps, setFps] = useState(0);

  async function connectOBS() {
    setStatus('connecting');
    setMessage('Connecting to OBS...');

    try {
      const snapshot = await obsService.connect(address, password, {
        onConnectionClosed: () => {
          setStatus('disconnected');
          setMessage('OBS connection closed.');
        },
        onSceneChanged: setCurrentScene,
        onSceneItemsChanged: setSceneItems,
        onStreamChanged: setStreamActive,
        onRecordingChanged: setRecording,
        onStatsChanged: (stats) => setFps(stats.fps),
        onAudioSourcesChanged: setAudioSources,
      });

      setScenes(snapshot.scenes);
      setCurrentScene(snapshot.currentScene);
      setSceneItems(snapshot.sceneItems);
      setStreamActive(snapshot.streamActive);
      setRecording(snapshot.recording);
      setAudioSources(snapshot.audioSources);
      setFps(snapshot.stats.fps);
      setStatus('connected');
      setMessage('Connected and authenticated with OBS.');
    } catch (error) {
      setStatus('error');
      setMessage(
        error instanceof Error ? error.message : 'OBS connection failed.'
      );
    }
  }

  async function disconnectOBS() {
    await obsService.disconnect();
    setStatus('disconnected');
    setScenes([]);
    setSceneItems([]);
    setAudioSources([]);
    setCurrentScene('');
    setMessage('Disconnected from OBS.');
  }

  async function switchScene(sceneName: string) {
    try {
      await obsService.setScene(sceneName);
      setMessage(`Scene command sent: ${sceneName}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Scene switch failed.');
    }
  }

  async function toggleVisibility(item: OBSSceneItem) {
    try {
      await obsService.setSceneItemVisibility(
        item.sceneName,
        item.sceneItemId,
        !item.enabled
      );
      await obsService.refreshSceneItems();
      setMessage(
        `${item.sourceName} visibility ${item.enabled ? 'disabled' : 'enabled'}.`
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Visibility change failed.'
      );
    }
  }

  async function toggleLock(item: OBSSceneItem) {
    try {
      await obsService.setSceneItemLocked(
        item.sceneName,
        item.sceneItemId,
        !item.locked
      );
      await obsService.refreshSceneItems();
      setMessage(
        `${item.sourceName} ${item.locked ? 'unlocked' : 'locked'}.`
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Lock change failed.');
    }
  }

  async function toggleMute(source: OBSAudioSource) {
    try {
      await obsService.setAudioMute(source.inputName, !source.muted);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Mute command failed.');
    }
  }

  async function changeVolume(source: OBSAudioSource, volume: number) {
    try {
      await obsService.setAudioVolume(source.inputName, volume);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Volume change failed.');
    }
  }

  const currentSceneItems = sceneItems.filter(
    (item) => item.sceneName === currentScene
  );

  return (
    <main style={{
      maxWidth: 900,
      margin: '40px auto',
      padding: 24,
      fontFamily: 'Arial, sans-serif',
      color: '#eeeeee',
      background: '#111116',
      minHeight: '80vh',
    }}>
      <h1>STREAMLINE / OBS SERVICE TEST</h1>
      <p>Temporary test environment. Your main dashboard is untouched.</p>

      <section style={{ border: '1px solid #444', padding: 20, marginTop: 24 }}>
        <h2>Connection</h2>

        <label>WebSocket address</label>
        <input
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          style={{ display: 'block', width: '100%', padding: 10, margin: '8px 0 16px' }}
        />

        <label>OBS WebSocket password</label>
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          style={{ display: 'block', width: '100%', padding: 10, margin: '8px 0 16px' }}
        />

        <button onClick={connectOBS} disabled={status === 'connecting'}>
          {status === 'connecting' ? 'Connecting...' : 'Connect to OBS'}
        </button>

        <button
          onClick={disconnectOBS}
          disabled={status !== 'connected'}
          style={{ marginLeft: 10 }}
        >
          Disconnect
        </button>

        <p>Status: <strong>{status.toUpperCase()}</strong></p>
        <p>{message}</p>
      </section>

      {status === 'connected' && (
        <>
          <section style={{ border: '1px solid #444', padding: 20, marginTop: 24 }}>
            <h2>Scene controls</h2>
            <p>Active scene: <strong>{currentScene || 'Unknown'}</strong></p>

            {scenes.map((scene) => (
              <button
                key={scene.sceneName}
                onClick={() => switchScene(scene.sceneName)}
                disabled={scene.sceneName === currentScene}
                style={{ margin: 5, padding: 12 }}
              >
                {scene.sceneName}
                {scene.sceneName === currentScene ? ' (ACTIVE)' : ''}
              </button>
            ))}
          </section>

          <section style={{ border: '1px solid #444', padding: 20, marginTop: 24 }}>
            <h2>Scene sources</h2>
            <p>
              Sources in the active scene:
              {' '}
              <strong>{currentScene || 'No scene selected'}</strong>
            </p>

            {currentSceneItems.length === 0 && (
              <p>No scene items detected in this scene.</p>
            )}

            {currentSceneItems.map((item) => (
              <div
                key={`${item.sceneName}-${item.sceneItemId}`}
                style={{
                  borderTop: '1px solid #444',
                  padding: '16px 0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 16,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <h3 style={{ margin: '0 0 8px' }}>{item.sourceName}</h3>
                  <p style={{ margin: 0, color: '#aaa' }}>
                    Visibility: {item.enabled ? 'Visible' : 'Hidden'}
                    {' | '}
                    Lock: {item.locked ? 'Locked' : 'Unlocked'}
                  </p>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={() => toggleVisibility(item)}>
                    {item.enabled ? 'Hide' : 'Show'}
                  </button>

                  <button onClick={() => toggleLock(item)}>
                    {item.locked ? 'Unlock' : 'Lock'}
                  </button>
                </div>
              </div>
            ))}
          </section>

          <section style={{ border: '1px solid #444', padding: 20, marginTop: 24 }}>
            <h2>Audio sources</h2>

            {audioSources.length === 0 && (
              <p>No controllable audio sources detected.</p>
            )}

            {audioSources.map((source) => (
              <div key={source.inputUuid || source.inputName} style={{
                borderTop: '1px solid #444',
                padding: '16px 0',
              }}>
                <h3>{source.inputName}</h3>

                <p>Mute status: {source.muted ? 'MUTED' : 'UNMUTED'}</p>

                <button onClick={() => toggleMute(source)}>
                  {source.muted ? 'Unmute' : 'Mute'}
                </button>

                <p>Volume: {Math.round(source.volume * 100)}%</p>

                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.01"
                  value={Math.min(2, source.volume)}
                  onChange={(event) =>
                    changeVolume(source, Number(event.target.value))
                  }
                  style={{ width: '100%' }}
                />
              </div>
            ))}
          </section>

          <section style={{ border: '1px solid #444', padding: 20, marginTop: 24 }}>
            <h2>OBS status</h2>
            <p>Streaming: {streamActive ? 'LIVE' : 'OFFLINE'}</p>
            <p>Recording: {recording ? 'RECORDING' : 'INACTIVE'}</p>
            <p>Active FPS: {fps}</p>
            <p>Note: Dropped frames and bitrate are not yet validated by this test.</p>
          </section>
        </>
      )}
    </main>
  );
}

const rootElement = document.getElementById('obs-test-root');

if (!rootElement) {
  throw new Error('OBS test root element was not found.');
}

createRoot(rootElement).render(<OBSTest />);
