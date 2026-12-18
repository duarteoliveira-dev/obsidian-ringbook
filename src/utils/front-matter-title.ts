import type { App, TFile } from 'obsidian';

// Minimal typing of the Front Matter Title plugin API.
// https://github.com/Snezhig/front-matter-plguin-api-provider
const PLUGIN_ID = 'obsidian-front-matter-title-plugin';
const FEATURE = 'explorer';

interface Resolver {
	resolve(path: string): string | null;
}
interface Listener {
	name: 'manager:update';
	cb: () => void;
}
interface TitleApi {
	getResolverFactory(): { createResolver(feature: string): Resolver } | null;
	getEventDispatcher(): {
		addListener(listener: Listener): unknown;
		removeListener(ref: unknown): void;
	} | null;
}
interface TitlePlugin {
	getDefer?(): { getApi(): TitleApi | null; awaitPlugin(): Promise<void> };
}

/**
 * Reads note titles from the Front Matter Title plugin when it is installed.
 * Falls back to the file name when it is missing or its Explorer feature is off.
 */
export class FrontMatterTitles {
	private resolver: Resolver | null = null;
	private listenerRef: unknown = null;
	private api: TitleApi | null = null;
	private disposed = false;

	constructor(
		private app: App,
		private onChange: () => void,
	) {}

	start(): void {
		this.disposed = false;
		const defer = this.plugin()?.getDefer?.();
		if (!defer) return;
		const attach = () => {
			if (this.disposed) return;
			this.api = defer.getApi();
			this.listen();
			this.onChange();
		};
		if (defer.getApi()) attach();
		else void defer.awaitPlugin().then(attach, () => undefined);
	}

	stop(): void {
		this.disposed = true;
		if (this.listenerRef) this.api?.getEventDispatcher()?.removeListener(this.listenerRef);
		this.listenerRef = null;
	}

	titleFor(note: TFile): string {
		return this.resolve(note.path) ?? note.basename;
	}

	private plugin(): TitlePlugin | null {
		const plugins = (this.app as unknown as {
			plugins?: { getPlugin(id: string): TitlePlugin | null };
		}).plugins;
		return plugins?.getPlugin(PLUGIN_ID) ?? null;
	}

	private listen(): void {
		const dispatcher = this.api?.getEventDispatcher();
		if (!dispatcher) return;
		this.listenerRef = dispatcher.addListener({
			name: 'manager:update',
			cb: () => this.onChange(),
		});
	}

	private resolve(path: string): string | null {
		try {
			this.resolver ??= this.api?.getResolverFactory()?.createResolver(FEATURE) ?? null;
			return this.resolver?.resolve(path) || null;
		} catch {
			return null;
		}
	}
}
