import { inject, onActivated, onDeactivated } from 'vue';
import type { Ref } from 'vue';
import { onBeforeRouteLeave } from '#imports';
import { mainKey } from './main-focus.ts';

/**
 * Keeps the reader's focus on a page that stays drawn while another tab shows. When a control of the
 * page opens another page, the focus goes to the frame's main once that page draws. On the way back
 * it goes to the control again, unless the reader is on a control of the frame, such as a tab.
 */
export function useKeptFocus(page: Readonly<Ref<HTMLElement | null>>): void {
  const main = inject(mainKey)!;
  let left: HTMLElement | undefined;
  const isLost = () => {
    const { activeElement, body } = document;
    return activeElement === body || main.value!.contains(activeElement);
  };
  onBeforeRouteLeave(() => {
    const { activeElement } = document;
    left =
      activeElement instanceof HTMLElement && page.value!.contains(activeElement)
        ? activeElement
        : undefined;
  });
  onDeactivated(() => {
    if (left !== undefined && isLost()) {
      // The whole site can leave the page too, and takes its main along.
      main.value?.focus({ preventScroll: true });
    }
  });
  onActivated(() => {
    if (isLost()) {
      left?.focus({ preventScroll: true });
    }
  });
}
