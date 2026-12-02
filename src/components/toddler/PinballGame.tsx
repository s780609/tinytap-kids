"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audioManager } from "@/lib/audio/AudioManager";
import { useSettings } from "@/lib/settings/SettingsContext";
import {
  FIELD_CX,
  PLUNGER_MAX_PULL,
  TABLE_H,
  TABLE_W,
  ballCount,
  createTable,
  isBallOnPlunger,
  recordTrails as _unused,
  releasePlunger,
  resetBall,
  setPlungerPull,
  stepTable,
  type Flipper,
  type Table,
} from "@/lib/pinball/pinballPhysics";
