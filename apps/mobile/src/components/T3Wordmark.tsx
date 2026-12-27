import { APP_MARK_C, APP_MARK_ONE } from "@t3tools/shared/appBrand";
import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function T3Wordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  return (
    <Svg accessible={false} height={props.height} width={props.height} viewBox="0 0 64 64">
      <ThemedPath
        d={APP_MARK_C + APP_MARK_ONE}
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
