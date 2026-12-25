import { Component, lazy, type ComponentProps, type ComponentType, type ReactNode } from "react";
import { t } from "../i18n/index.ts";

type BoundaryProps = { render(): ReactNode; onRetry(): void };

/** A screen chunk that could not be downloaded. */
class ChunkLoadError extends Error {}

/**
 * A screen chunk that failed to load shows an error with a retry, like other screens. Any
 * other error (a bug in the screen) is passed on unchanged, as before the screens were lazy.
 */
class ScreenBoundary extends Component<BoundaryProps, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  retry = () => {
    this.props.onRetry();
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (error === null) return this.props.render();
    if (!(error instanceof ChunkLoadError)) throw error;
    return (
      <div role="alert">
        <p>{t("app.error")}</p>
        <button type="button" onClick={this.retry}>
          {t("app.retry")}
        </button>
      </div>
    );
  }
}

/**
 * A screen loaded on first use (its own chunk). Wrap the result in <Suspense> for the
 * loading state; a failed load shows an error with a retry that asks for the chunk again.
 */
export function lazyScreen<P extends object>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<P> {
  const asModule = () =>
    load().then(
      (component) => ({ default: component }),
      (cause: unknown) => {
        throw new ChunkLoadError("screen chunk failed to load", { cause });
      },
    );
  let Inner = lazy(asModule);
  return function LazyScreen(props: P) {
    return (
      <ScreenBoundary
        render={() => <Inner {...(props as ComponentProps<typeof Inner>)} />}
        onRetry={() => {
          Inner = lazy(asModule);
        }}
      />
    );
  };
}
