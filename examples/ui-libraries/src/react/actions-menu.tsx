/** @jsxImportSource react */
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';

/** Radix UI DropdownMenu: keyboard navigation and a portaled list. Reports the chosen action. */
export function ActionsMenu(props: { actions: string[]; onAction: (action: string) => void }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>Actions</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" sideOffset={4}>
          {props.actions.map((action) => (
            <DropdownMenu.Item key={action} className="menu-item" onSelect={() => props.onAction(action)}>
              {action}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
