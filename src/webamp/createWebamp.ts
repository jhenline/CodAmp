import Webamp from "webamp";
import type { WebampTrackDescriptor } from "./codaTrackSource";

export interface CreateWebampOptions {
  container: HTMLElement;
  initialTracks?: WebampTrackDescriptor[];
}

export async function createWebamp(options: CreateWebampOptions): Promise<Webamp> {
  const webamp = new Webamp({
    initialTracks: options.initialTracks ?? [],
    enableHotkeys: true,
  });

  await webamp.renderInto(options.container);
  return webamp;
}