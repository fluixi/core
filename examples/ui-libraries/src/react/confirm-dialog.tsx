/** @jsxImportSource react */
import * as Dialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';

/**
 * Radix UI Dialog: portaled to the end of the body, with its focus trap, Escape and outside
 * click. Its children come from the Fluixi page.
 */
export function ConfirmDialog(props: { title: string; onConfirm: () => void; children?: ReactNode }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger>Open the Radix dialog</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="dialog">
          <Dialog.Title>{props.title}</Dialog.Title>
          <Dialog.Description>The part below is a Fluixi component.</Dialog.Description>
          {props.children}
          <div className="row">
            <Dialog.Close>Cancel</Dialog.Close>
            <Dialog.Close onClick={props.onConfirm}>Confirm</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
