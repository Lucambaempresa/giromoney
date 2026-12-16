import { LoadingAptus, type LoadingAptusProps } from './LoadingAptus';

export type LoadingGiroProps = LoadingAptusProps;

export function LoadingGiro(props: LoadingGiroProps) {
  return <LoadingAptus {...props} />;
}
