
import OBSWebSocket from 'obs-websocket-js';

export type OBSConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export interface OBSScene {
  sceneName: string;
  sceneIndex: number;
}

export interface OBSSceneItem {
  sceneName: string;
  sceneItemId: number;
  sourceName: string;
  sourceUuid?: string;
  sourceType?: string;
  enabled: boolean;
  locked: boolean;
}

export interface OBSAudioSource {
  inputName: string;
  inputUuid?: string;
  inputKind?: string;
  muted: boolean;
  volume: number;
  volumeDb: number;
}

export interface OBSStreamStats {
  fps: number;
  droppedFrames: number;
  bitrate: number;
}

export interface OBSConnectionSnapshot {
  scenes: OBSScene[];
  currentScene: string;
  streamActive: boolean;
  recording: boolean;
  stats: OBSStreamStats;
  audioSources: OBSAudioSource[];
  sceneItems: OBSSceneItem[];
}

export interface OBSEventHandlers {
  onConnectionClosed?: () => void;
  onSceneChanged?: (sceneName: string) => void;
  onStreamChanged?: (active: boolean) => void;
  onRecordingChanged?: (active: boolean) => void;
  onStatsChanged?: (stats: OBSStreamStats) => void;
  onAudioSourcesChanged?: (sources: OBSAudioSource[]) => void;
  onSceneItemsChanged?: (items: OBSSceneItem[]) => void;
}

type OBSInput = {
  inputName: string;
  inputUuid?: string;
  inputKind?: string;
};

type RawSceneItem = {
  sceneItemId: number;
  sourceName: string;
  sourceUuid?: string;
  inputKind?: string;
  sceneItemEnabled?: boolean;
  sceneItemLocked?: boolean;
};

class OBSService {
  private client: OBSWebSocket | null = null;
  private handlers: OBSEventHandlers = {};
  private scenes: string[] = [];
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;

  get isConnected(): boolean {
    return this.client !== null;
  }

  private requireClient(): OBSWebSocket {
    if (!this.client) {
      throw new Error('OBS is not connected.');
    }

    return this.client;
  }

  private async getAudioSource(
    input: OBSInput
  ): Promise<OBSAudioSource | null> {
    const client = this.requireClient();

    try {
      const [muteData, volumeData] = await Promise.all([
        client.call('GetInputMute', {
          inputName: input.inputName,
        }),
        client.call('GetInputVolume', {
          inputName: input.inputName,
        }),
      ]);

      return {
        inputName: input.inputName,
        inputUuid: input.inputUuid,
        inputKind: input.inputKind,
        muted: muteData.inputMuted,
        volume: volumeData.inputVolumeMul,
        volumeDb: volumeData.inputVolumeDb,
      };
    } catch {
      return null;
    }
  }

  private async getSceneItemsForScene(
    sceneName: string
  ): Promise<OBSSceneItem[]> {
    const client = this.requireClient();

    const data = await client.call('GetSceneItemList', {
      sceneName,
    });

    const rawItems = data.sceneItems as RawSceneItem[];

    const items = await Promise.all(
      rawItems.map(async (item) => {
        const [enabledData, lockedData] = await Promise.all([
          client.call('GetSceneItemEnabled', {
            sceneName,
            sceneItemId: item.sceneItemId,
          }),
          client.call('GetSceneItemLocked', {
            sceneName,
            sceneItemId: item.sceneItemId,
          }),
        ]);

        return {
          sceneName,
          sceneItemId: item.sceneItemId,
          sourceName: item.sourceName,
          sourceUuid: item.sourceUuid,
          sourceType: item.inputKind,
          enabled: enabledData.sceneItemEnabled,
          locked: lockedData.sceneItemLocked,
        };
      })
    );

    return items;
  }

  async getSceneItems(): Promise<OBSSceneItem[]> {
    const results = await Promise.all(
      this.scenes.map((sceneName) =>
        this.getSceneItemsForScene(sceneName)
      )
    );

    return results.flat();
  }

  async refreshSceneItems(): Promise<void> {
    try {
      const items = await this.getSceneItems();
      this.handlers.onSceneItemsChanged?.(items);
    } catch {
      // Ignore refresh errors during disconnection.
    }
  }

  async setSceneItemVisibility(
    sceneName: string,
    sceneItemId: number,
    enabled: boolean
  ): Promise<void> {
    await this.requireClient().call('SetSceneItemEnabled', {
      sceneName,
      sceneItemId,
      sceneItemEnabled: enabled,
    });

    await this.refreshSceneItems();
  }

  async setSceneItemLocked(
    sceneName: string,
    sceneItemId: number,
    locked: boolean
  ): Promise<void> {
    await this.requireClient().call('SetSceneItemLocked', {
      sceneName,
      sceneItemId,
      sceneItemLocked: locked,
    });

    await this.refreshSceneItems();
  }

  async connect(
    address: string,
    password: string,
    handlers: OBSEventHandlers = {}
  ): Promise<OBSConnectionSnapshot> {
    if (this.client) {
      await this.disconnect();
    }

    this.handlers = handlers;

    const client = new OBSWebSocket();
    this.client = client;

    try {
      await client.connect(
        address,
        password || undefined,
        { rpcVersion: 1 }
      );

      client.on('CurrentProgramSceneChanged', (data) => {
        this.handlers.onSceneChanged?.(data.sceneName);
      });

      client.on('StreamStateChanged', (data) => {
        this.handlers.onStreamChanged?.(data.outputActive);
      });

      client.on('RecordStateChanged', (data) => {
        this.handlers.onRecordingChanged?.(data.outputActive);
      });

      client.on('Stats' as never, ((data: {
        activeFps?: number;
        outputSkippedFrames?: number;
        outputTotalFrames?: number;
      }) => {
        this.handlers.onStatsChanged?.({
          fps: Math.round(data.activeFps ?? 0),
          droppedFrames: data.outputSkippedFrames ?? 0,
          bitrate: 0,
        });
      }) as never);

      client.on('InputMuteStateChanged', () => {
        void this.refreshAudioSources();
      });

      client.on('InputVolumeChanged', () => {
        void this.refreshAudioSources();
      });

      client.on('SceneItemEnableStateChanged', () => {
        void this.refreshSceneItems();
      });

      client.on('SceneItemLockStateChanged', () => {
        void this.refreshSceneItems();
      });

      client.on('ConnectionClosed', () => {
        this.client = null;
        this.clearRefreshTimer();
        this.handlers.onConnectionClosed?.();
      });

      const [
        sceneData,
        streamData,
        recordData,
        statsData,
        audioData,
      ] = await Promise.all([
        client.call('GetSceneList'),
        client.call('GetStreamStatus'),
        client.call('GetRecordStatus'),
        client.call('GetStats'),
        client.call('GetInputList'),
      ]);

      this.scenes = sceneData.scenes.map(
        (scene) => String(scene.sceneName)
      );

      const [audioInputs, sceneItems] = await Promise.all([
        Promise.all(
          (audioData.inputs as OBSInput[]).map((input) =>
            this.getAudioSource(input)
          )
        ),
        this.getSceneItems(),
      ]);

      return {
        scenes: sceneData.scenes.map((scene, index) => ({
          sceneName: String(scene.sceneName),
          sceneIndex: index,
        })),
        currentScene: sceneData.currentProgramSceneName,
        streamActive: streamData.outputActive,
        recording: recordData.outputActive,
        stats: {
          fps: Math.round(statsData.activeFps ?? 0),
          droppedFrames: 0,
          bitrate: 0,
        },
        audioSources: audioInputs.filter(
          (source): source is OBSAudioSource => source !== null
        ),
        sceneItems,
      };
    } catch (error) {
      if (this.client === client) {
        this.client = null;
      }

      try {
        await client.disconnect();
      } catch {
        // Connection may already be closed.
      }

      throw error;
    }
  }

  private clearRefreshTimer(): void {
    if (this.refreshTimer !== null) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  async disconnect(): Promise<void> {
    const client = this.client;

    this.client = null;
    this.handlers = {};
    this.scenes = [];
    this.clearRefreshTimer();

    if (client) {
      try {
        await client.disconnect();
      } catch {
        // Connection may already be closed.
      }
    }
  }

  async getScenes(): Promise<{
    scenes: OBSScene[];
    currentScene: string;
  }> {
    const data = await this.requireClient().call('GetSceneList');

    this.scenes = data.scenes.map(
      (scene) => String(scene.sceneName)
    );

    return {
      scenes: data.scenes.map((scene, index) => ({
        sceneName: String(scene.sceneName),
        sceneIndex: index,
      })),
      currentScene: data.currentProgramSceneName,
    };
  }

  async setScene(sceneName: string): Promise<void> {
    await this.requireClient().call('SetCurrentProgramScene', {
      sceneName,
    });
  }

  async startStream(): Promise<void> {
    await this.requireClient().call('StartStream');
  }

  async stopStream(): Promise<void> {
    await this.requireClient().call('StopStream');
  }

  async startRecording(): Promise<void> {
    await this.requireClient().call('StartRecord');
  }

  async stopRecording(): Promise<void> {
    await this.requireClient().call('StopRecord');
  }

  async getAudioSources(): Promise<OBSAudioSource[]> {
    const audioData = await this.requireClient().call('GetInputList');

    const sources = await Promise.all(
      (audioData.inputs as OBSInput[]).map((input) =>
        this.getAudioSource(input)
      )
    );

    return sources.filter(
      (source): source is OBSAudioSource => source !== null
    );
  }

  async refreshAudioSources(): Promise<void> {
    try {
      const sources = await this.getAudioSources();
      this.handlers.onAudioSourcesChanged?.(sources);
    } catch {
      // Ignore refresh failures during disconnection.
    }
  }

  async setAudioMute(
    inputName: string,
    muted: boolean
  ): Promise<void> {
    await this.requireClient().call('SetInputMute', {
      inputName,
      inputMuted: muted,
    });

    await this.refreshAudioSources();
  }

  async setAudioVolume(
    inputName: string,
    volume: number
  ): Promise<void> {
    const safeVolume = Math.min(20, Math.max(0, volume));

    await this.requireClient().call('SetInputVolume', {
      inputName,
      inputVolumeMul: safeVolume,
    });

    await this.refreshAudioSources();
  }

  async toggleAudioMute(inputName: string): Promise<void> {
    await this.requireClient().call('ToggleInputMute', {
      inputName,
    });

    await this.refreshAudioSources();
  }

  async getStreamStats(): Promise<OBSStreamStats> {
    const data = await this.requireClient().call('GetStats');

    return {
      fps: Math.round(data.activeFps ?? 0),
      droppedFrames: 0,
      bitrate: 0,
    };
  }
}

export const obsService = new OBSService();
