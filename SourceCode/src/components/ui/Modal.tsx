type ModalProps = {
  title?: string;
  children?: React.ReactNode;
};

export function Modal({ title, children }: ModalProps) {
  return (
    <div>
      {title ? <h2>{title}</h2> : null}
      {children}
    </div>
  );
}
