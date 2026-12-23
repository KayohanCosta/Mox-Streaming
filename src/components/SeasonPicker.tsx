import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import type { Season } from "@/lib/tmdb";

interface Props {
  seasons: Season[];
  selected: number;
  onChange: (season: number) => void;
}

export default function SeasonPicker({ seasons, selected, onChange }: Props) {
  return <Select.Root value={String(selected)} onValueChange={value => onChange(Number(value))}>
    <Select.Trigger className="season-picker-trigger" aria-label={`Selecionar temporada: Temporada ${selected}`}>
      <Select.Value /><Select.Icon asChild><ChevronDown size={18} aria-hidden="true" /></Select.Icon>
    </Select.Trigger>
    <Select.Portal>
      <Select.Content className="season-picker-dropdown" data-season-dropdown position="popper" align="end" sideOffset={7} collisionPadding={12}>
        <Select.ScrollUpButton className="season-picker-scroll"><ChevronUp size={16} aria-hidden="true" /></Select.ScrollUpButton>
        <Select.Viewport className="season-picker-options">
          {seasons.map(season => <Select.Item className="season-picker-option" key={season.season_number} value={String(season.season_number)}>
            <Select.ItemText>Temporada {season.season_number}</Select.ItemText>
            <Select.ItemIndicator><Check size={17} aria-hidden="true" /></Select.ItemIndicator>
          </Select.Item>)}
        </Select.Viewport>
        <Select.ScrollDownButton className="season-picker-scroll"><ChevronDown size={16} aria-hidden="true" /></Select.ScrollDownButton>
      </Select.Content>
    </Select.Portal>
  </Select.Root>;
}
