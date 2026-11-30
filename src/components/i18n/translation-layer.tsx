'use client';

import { useEffect } from 'react';
import { translate } from '@/lib/i18n/translate';
import type { Locale } from '@/lib/i18n/config';

const ATTRIBUTES = ['placeholder', 'aria-label', 'title'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);

/**
 * Couche de traduction de l'interface : en anglais, remplace après l'affichage les
 * textes français connus du dictionnaire (et suit les changements de l'écran).
 * Les zones marquées data-no-translate (données saisies) ne sont pas touchées.
 */
export function TranslationLayer({ locale }: { locale: Locale }) {
  useEffect(() => {
    document.documentElement.lang = locale;
    if (locale === 'fr') return;
    const translateNode = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const parent = node.parentElement;
        if (!parent || SKIP.has(parent.tagName) || parent.closest('[data-no-translate]')) return;
        const value = node.nodeValue ?? '';
        if (!/[A-Za-zÀ-ÿ]/.test(value)) return;
        const next = translate(locale, value);
        if (next !== value) node.nodeValue = next;
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      const element = node as Element;
      if (SKIP.has(element.tagName) || element.closest('[data-no-translate]')) return;
      for (const attribute of ATTRIBUTES) {
        const value = element.getAttribute(attribute);
        if (value) {
          const next = translate(locale, value);
          if (next !== value) element.setAttribute(attribute, next);
        }
      }
      element.childNodes.forEach(translateNode);
    };
    translateNode(document.body);
    const [title, ...rest] = document.title.split(' | ');
    document.title = [translate(locale, title), ...rest].join(' | ');
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'childList') mutation.addedNodes.forEach(translateNode);
        else translateNode(mutation.target);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
    return () => observer.disconnect();
  }, [locale]);
  return null;
}
