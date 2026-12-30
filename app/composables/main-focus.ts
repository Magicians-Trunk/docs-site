import type { InjectionKey, ShallowRef } from 'vue';

/**
 * The part of the frame that holds the page, which can take the focus. The frame provides it, for a
 * page that sends its reader on to another page.
 */
export const mainKey: InjectionKey<Readonly<ShallowRef<HTMLElement | null>>> = Symbol('main');
