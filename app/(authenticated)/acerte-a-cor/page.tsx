"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, PointerEvent } from "react";
import { api } from "@/services/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Header } from "@/components/Header";

type AcerteACor = {
  id: string;
  original_color: string;
  picked_color: string;
  image_url: string;
  description: string;
  background: string;
};

type AcerteACorResponse = {
  acerteACor: AcerteACor;
};

type AcerteACorListResponse = {
  cores: AcerteACor[];
};

type Room = {
  id: number;
  name: string;
  maxPlayers: number;
  hasPassword: boolean;
};

const MAX_PREVIEW_DIMENSION = 1200;

function rgbToHsl(red: number, green: number, blue: number) {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  const lightness = (max + min) / 2;
  let saturation = 0;

  if (delta !== 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));

    switch (max) {
      case r:
        hue = ((g - b) / delta) % 6;
        break;
      case g:
        hue = (b - r) / delta + 2;
        break;
      default:
        hue = (r - g) / delta + 4;
    }

    hue *= 60;
    if (hue < 0) hue += 360;
  }

  return { hue, saturation, lightness };
}

function rgbToHsv(red: number, green: number, blue: number) {
  const { hue } = rgbToHsl(red, green, blue);
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);

  return {
    hue,
    saturation: max === 0 ? 0 : (max - min) / max,
    value: max,
  };
}

function hsvToHex(hue: number, saturation: number, value: number) {
  const chroma = value * saturation;
  const hueSection = ((hue % 360) + 360) % 360 / 60;
  const secondary = chroma * (1 - Math.abs((hueSection % 2) - 1));
  const offset = value - chroma;
  let red = 0;
  let green = 0;
  let blue = 0;

  if (hueSection < 1) {
    [red, green, blue] = [chroma, secondary, 0];
  } else if (hueSection < 2) {
    [red, green, blue] = [secondary, chroma, 0];
  } else if (hueSection < 3) {
    [red, green, blue] = [0, chroma, secondary];
  } else if (hueSection < 4) {
    [red, green, blue] = [0, secondary, chroma];
  } else if (hueSection < 5) {
    [red, green, blue] = [secondary, 0, chroma];
  } else {
    [red, green, blue] = [chroma, 0, secondary];
  }

  return `#${[red, green, blue]
    .map((channel) =>
      Math.round((channel + offset) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function normalizeHex(hex: string) {
  const value = hex.trim().replace(/^#/, "");
  if (/^[\da-f]{3}$/i.test(value)) {
    return `#${value
      .split("")
      .map((digit) => `${digit}${digit}`)
      .join("")
      .toLowerCase()}`;
  }
  return /^[\da-f]{6}$/i.test(value) ? `#${value.toLowerCase()}` : null;
}

function randomHexColor(excludedColor: string) {
  let color = excludedColor.toLowerCase();
  while (color === excludedColor.toLowerCase()) {
    color = `#${Math.floor(Math.random() * 0x1000000)
      .toString(16)
      .padStart(6, "0")}`;
  }
  return color;
}

function getChallengeName(challenge: AcerteACor) {
  const fileName = challenge.image_url
    .split("?")[0]
    .split("/")
    .pop()
    ?.replace(/\.[^.]+$/, "")
    .replaceAll("+", " ");

  return fileName || challenge.description || "Desafio";
}

function hexToRgb(hex: string) {
  const value = hex.replace("#", "");
  return {
    red: Number.parseInt(value.slice(0, 2), 16),
    green: Number.parseInt(value.slice(2, 4), 16),
    blue: Number.parseInt(value.slice(4, 6), 16),
  };
}

function hexToHsl(hex: string) {
  const { red, green, blue } = hexToRgb(hex);
  return rgbToHsl(red, green, blue);
}

function hexToHsv(hex: string) {
  const { red, green, blue } = hexToRgb(hex);
  return rgbToHsv(red, green, blue);
}

function calculateColorScore(hex: string, originalColor: string) {
  const selected = hexToRgb(hex);
  const original = hexToRgb(originalColor);
  const maxDistance = Math.hypot(
    Math.max(original.red, 255 - original.red),
    Math.max(original.green, 255 - original.green),
    Math.max(original.blue, 255 - original.blue),
  );
  const distance = Math.hypot(
    selected.red - original.red,
    selected.green - original.green,
    selected.blue - original.blue,
  );
  return Math.max(
    0,
    Math.round(100 * (1 - distance / maxDistance)),
  );
}

type RecolorablePixels = {
  indexes: Uint32Array;
  lightness: Float32Array;
};

function findRecolorablePixels(
  source: ImageData,
  pickedColor: string,
): RecolorablePixels {
  const picked = hexToHsl(pickedColor);
  const matchesPickedColor = (
    hue: number,
    saturation: number,
    lightness: number,
  ) => {
    const hueDifference = Math.abs(hue - picked.hue);
    const normalizedHueDifference = Math.min(
      hueDifference,
      360 - hueDifference,
    );

    return picked.saturation < 0.08
      ? saturation < 0.08 && Math.abs(lightness - picked.lightness) < 0.08
      : normalizedHueDifference <= 15 &&
        saturation >= picked.saturation * 0.6;
  };
  let count = 0;

  for (let index = 0; index < source.data.length; index += 4) {
    const pixel = rgbToHsl(
      source.data[index],
      source.data[index + 1],
      source.data[index + 2],
    );
    if (matchesPickedColor(pixel.hue, pixel.saturation, pixel.lightness)) {
      count += 1;
    }
  }

  const indexes = new Uint32Array(count);
  const lightness = new Float32Array(count);
  let matchIndex = 0;

  for (let index = 0; index < source.data.length; index += 4) {
    const pixel = rgbToHsl(
      source.data[index],
      source.data[index + 1],
      source.data[index + 2],
    );
    if (!matchesPickedColor(pixel.hue, pixel.saturation, pixel.lightness)) {
      continue;
    }

    indexes[matchIndex] = index / 4;
    lightness[matchIndex] = pixel.lightness;
    matchIndex += 1;
  }

  return { indexes, lightness };
}

function recolorImage(
  source: ImageData,
  result: ImageData,
  hexColor: string,
  originalColor: string,
  pickedColor: string,
  pixels: RecolorablePixels,
  splitAtCenter: boolean,
) {
  const guessTarget = hexToHsl(hexColor);
  const originalTarget = hexToHsl(originalColor);
  const picked = hexToHsl(pickedColor);
  const centerX = Math.floor(source.width / 2);

  for (let matchIndex = 0; matchIndex < pixels.indexes.length; matchIndex += 1) {
    const pixelIndex = pixels.indexes[matchIndex];
    const index = pixelIndex * 4;
    const isRightSide =
      splitAtCenter && pixelIndex % source.width >= centerX;

    if (isRightSide && pickedColor !== "#fb027e") {
      result.data[index] = source.data[index];
      result.data[index + 1] = source.data[index + 1];
      result.data[index + 2] = source.data[index + 2];
      continue;
    }

    const target = isRightSide ? originalTarget : guessTarget;
    const hueSection = target.hue / 60;
    const hueFactor = 1 - Math.abs((hueSection % 2) - 1);
    const lightness = Math.min(
      1,
      Math.max(
        0,
        target.lightness + pixels.lightness[matchIndex] - picked.lightness,
      ),
    );
    const chroma = (1 - Math.abs(2 * lightness - 1)) * target.saturation;
    const secondary = chroma * hueFactor;
    const offset = lightness - chroma / 2;
    let red = 0;
    let green = 0;
    let blue = 0;

    if (hueSection < 1) {
      red = chroma;
      green = secondary;
    } else if (hueSection < 2) {
      red = secondary;
      green = chroma;
    } else if (hueSection < 3) {
      green = chroma;
      blue = secondary;
    } else if (hueSection < 4) {
      green = secondary;
      blue = chroma;
    } else if (hueSection < 5) {
      red = secondary;
      blue = chroma;
    } else {
      red = chroma;
      blue = secondary;
    }

    result.data[index] = Math.round((red + offset) * 255);
    result.data[index + 1] = Math.round((green + offset) * 255);
    result.data[index + 2] = Math.round((blue + offset) * 255);
  }

  return result;
}

export default function AcerteACorPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const originalImageRef = useRef<ImageData | null>(null);
  const renderImageRef = useRef<ImageData | null>(null);
  const recolorablePixelsRef = useRef<RecolorablePixels | null>(null);
  const selectedChallengeRef = useRef<AcerteACor | null>(null);
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Acerte a Cor | BUBet";

    return () => {
      document.title = previousTitle;
    };
  }, []);
  const [mode, setMode] = useState<"choice" | "multiplayer" | "train">(
    "choice",
  );
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomName, setRoomName] = useState("");
  const [roomPassword, setRoomPassword] = useState("");
  const [maxPlayers, setMaxPlayers] = useState(2);
  const [color, setColor] = useState("#000000");
  const [hue, setHue] = useState(0);
  const [hexInput, setHexInput] = useState("000000");
  const [imageReady, setImageReady] = useState(false);
  const [score, setScore] = useState<number | null>(null);
  const [challenge, setChallenge] = useState<AcerteACor | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isChallengeListOpen, setIsChallengeListOpen] = useState(false);
  const [challengeOptions, setChallengeOptions] = useState<AcerteACor[]>([]);
  const [isChallengeListLoading, setIsChallengeListLoading] = useState(false);
  const [challengeListError, setChallengeListError] = useState<string | null>(
    null,
  );
  const pickerColor = { ...hexToHsv(color), hue };
  const logoBackground = challenge?.background ?? "dark";
  const isLightLogoBackground =
    logoBackground === "light" ||
    (logoBackground.startsWith("#") &&
      hexToHsl(logoBackground).lightness >= 0.5);

  const updateColor = (nextColor: string) => {
    setColor(nextColor);
    setHexInput(nextColor.slice(1).toUpperCase());
    setScore(null);
  };

  const updateFromSquare = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const saturation = Math.min(
      1,
      Math.max(0, (event.clientX - bounds.left) / bounds.width),
    );
    const value =
      1 -
      Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height));

    updateColor(hsvToHex(pickerColor.hue, saturation, value));
  };

  const handleSquareKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    let saturation = pickerColor.saturation;
    let value = pickerColor.value;

    switch (event.key) {
      case "ArrowLeft":
        saturation -= step;
        break;
      case "ArrowRight":
        saturation += step;
        break;
      case "ArrowDown":
        value -= step;
        break;
      case "ArrowUp":
        value += step;
        break;
      default:
        return;
    }

    event.preventDefault();
    saturation = Math.min(1, Math.max(0, saturation));
    value = Math.min(1, Math.max(0, value));
    updateColor(hsvToHex(pickerColor.hue, saturation, value));
  };

  useEffect(() => {
    if (mode !== "train") return;

    let cancelled = false;
    let image: HTMLImageElement | null = null;

    const fail = (message: string) => {
      if (cancelled) return;
      setLoadError(message);
      setIsLoading(false);
    };

    const loadChallenge = async () => {
      setIsLoading(true);
      setLoadError(null);
      setChallenge(null);
      setImageReady(false);
      setScore(null);
      originalImageRef.current = null;
      renderImageRef.current = null;
      recolorablePixelsRef.current = null;

      try {
        const selectedChallenge = selectedChallengeRef.current;
        const response = selectedChallenge
          ? null
          : await api.get<AcerteACorResponse>("/acerteacor", {
              withCredentials: true,
            });
        const result = selectedChallenge ?? response?.data?.acerteACor;

        if (
          !result ||
          typeof result.original_color !== "string" ||
          typeof result.picked_color !== "string" ||
          typeof result.image_url !== "string" ||
          !result.image_url.trim() ||
          typeof result.background !== "string"
        ) {
          throw new Error("A resposta da API não contém os dados esperados.");
        }

        const background = result.background.trim().toLowerCase();
        let normalizedBackground: string;
        if (background === "dark" || background === "light") {
          normalizedBackground = background;
        } else if (background.startsWith("#")) {
          const hexBackground = normalizeHex(background);
          if (!hexBackground) {
            throw new Error("A API retornou uma cor de fundo inválida.");
          }
          normalizedBackground = hexBackground;
        } else {
          throw new Error("A API retornou um fundo inválido.");
        }

        const originalColor = normalizeHex(result.original_color);
        if (!originalColor) {
          throw new Error("A API retornou uma cor original inválida.");
        }
        const pickedColor = normalizeHex(result.picked_color);
        if (!pickedColor) {
          throw new Error("A API retornou uma cor selecionada inválida.");
        }

        const nextChallenge = {
          ...result,
          original_color: originalColor,
          picked_color: pickedColor,
          background: normalizedBackground,
        };
        if (cancelled) return;

        setChallenge(nextChallenge);
        const randomColor = randomHexColor(pickedColor);
        setColor(randomColor);
        setHue(hexToHsv(randomColor).hue);
        setHexInput(randomColor.slice(1).toUpperCase());

        image = new window.Image();
        image.crossOrigin = "anonymous";
        image.fetchPriority = "high";
        image.onload = () => {
          if (cancelled || !image) return;

          const scale = Math.min(
            1,
            MAX_PREVIEW_DIMENSION /
              Math.max(image.naturalWidth, image.naturalHeight),
          );
          const width = Math.max(1, Math.round(image.naturalWidth * scale));
          const height = Math.max(1, Math.round(image.naturalHeight * scale));
          const sourceCanvas = document.createElement("canvas");
          sourceCanvas.width = width;
          sourceCanvas.height = height;
          const context = sourceCanvas.getContext("2d", {
            willReadFrequently: true,
          });

          if (!context) {
            fail("Não foi possível preparar a imagem para a pré-visualização.");
            return;
          }

          try {
            context.imageSmoothingEnabled = true;
            context.imageSmoothingQuality = "high";
            context.drawImage(image, 0, 0, width, height);
            const originalImage = context.getImageData(
              0,
              0,
              width,
              height,
            );
            originalImageRef.current = originalImage;
            renderImageRef.current = new ImageData(
              new Uint8ClampedArray(originalImage.data),
              originalImage.width,
              originalImage.height,
            );
            recolorablePixelsRef.current = findRecolorablePixels(
              originalImage,
              nextChallenge.picked_color,
            );
          } catch {
            fail(
              "O navegador não conseguiu acessar os pixels da imagem. Verifique a configuração CORS do armazenamento.",
            );
            return;
          }

          setImageReady(true);
          setIsLoading(false);
        };
        image.onerror = () => {
          fail(
            "Não foi possível carregar a imagem da API. Verifique a URL e a configuração CORS do armazenamento.",
          );
        };
        image.src = nextChallenge.image_url;
      } catch (error) {
        fail(
          error instanceof Error
            ? `Não foi possível carregar o desafio: ${error.message}`
            : "Não foi possível carregar o desafio devido a um erro inesperado.",
        );
      }
    };

    void loadChallenge();

    return () => {
      cancelled = true;
      if (image) {
        image.onload = null;
        image.onerror = null;
      }
    };
  }, [loadAttempt, mode]);

  const openChallengeList = async () => {
    setIsChallengeListOpen(true);
    setIsChallengeListLoading(true);
    setChallengeListError(null);

    try {
      const response = await api.get<AcerteACorListResponse>(
        "/acerteacor/all",
        { withCredentials: true },
      );
      const cores = response.data?.cores;
      if (!Array.isArray(cores)) {
        throw new Error("A resposta da API não contém a lista de desafios.");
      }
      setChallengeOptions(cores);
    } catch (error) {
      setChallengeListError(
        error instanceof Error
          ? `Não foi possível listar os desafios: ${error.message}`
          : "Não foi possível listar os desafios devido a um erro inesperado.",
      );
    } finally {
      setIsChallengeListLoading(false);
    }
  };

  const selectChallenge = (selectedChallenge: AcerteACor) => {
    selectedChallengeRef.current = selectedChallenge;
    setIsChallengeListOpen(false);
    setLoadAttempt((attempt) => attempt + 1);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    const originalImage = originalImageRef.current;
    const renderImage = renderImageRef.current;
    const recolorablePixels = recolorablePixelsRef.current;

    if (
      !imageReady ||
      !canvas ||
      !context ||
      !originalImage ||
      !renderImage ||
      !recolorablePixels ||
      !challenge
    ) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      if (
        canvas.width !== originalImage.width ||
        canvas.height !== originalImage.height
      ) {
        canvas.width = originalImage.width;
        canvas.height = originalImage.height;
      }

      context.putImageData(
        recolorImage(
          originalImage,
          renderImage,
          color,
          challenge.original_color,
          challenge.picked_color,
          recolorablePixels,
          score !== null,
        ),
        0,
        0,
      );
    });

    return () => window.cancelAnimationFrame(frame);
  }, [challenge, color, imageReady, score]);

  const createRoom = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = roomName.trim();
    if (!name) return;

    setRooms((currentRooms) => [
      ...currentRooms,
      {
        id: Date.now(),
        name,
        maxPlayers,
        hasPassword: roomPassword.length > 0,
      },
    ]);
    setRoomName("");
    setRoomPassword("");
  };

  return (
    <>
      <Dialog
        open={mode !== "train"}
        onOpenChange={(open) => {
          if (open) setMode("choice");
        }}
      >
        <DialogContent
          className={`max-h-[calc(100dvh-2rem)] overflow-y-auto border-white/10 bg-slate-950 p-5 text-slate-100 sm:p-8 [&>button]:hidden ${
            mode === "multiplayer"
              ? "w-[calc(100vw-2rem)] max-w-5xl"
              : "max-w-xl"
          }`}
        >
          {mode === "choice" ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex justify-center">
                  <Image
                    src="/logos/acerte-cor-logo.png"
                    alt="Acerte a Cor"
                    width={240}
                    height={160}
                    className="h-auto w-48"
                  />
                </DialogTitle>
                <DialogDescription className="text-center text-slate-400">
                  Escolha como deseja jogar.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 pt-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode("train")}
                  className="rounded-xl border border-sky-300/30 bg-sky-300/10 p-6 text-left transition hover:border-sky-300/70 hover:bg-sky-300/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                >
                  <span className="block text-lg font-semibold text-sky-200">
                    Treinar
                  </span>
                  <span className="mt-2 block text-sm leading-6 text-slate-400">
                    Jogue sozinho e tente acertar a cor original.
                  </span>
                </button>
                <button
                  type="button"
                  disabled
                  className="cursor-not-allowed rounded-xl border border-white/10 bg-white/[0.04] p-6 text-left opacity-50"
                >
                  <span className="block text-lg font-semibold text-white">
                    Multiplayer
                  </span>
                  <span className="mt-2 block text-sm leading-6 text-slate-400">
                    Em breve.
                  </span>
                </button>
              </div>
            </>
          ) : (
            <>
              <DialogHeader>
                <button
                  type="button"
                  onClick={() => setMode("choice")}
                  className="mb-1 w-fit text-sm font-medium text-sky-300 hover:text-sky-200"
                >
                  ← Voltar
                </button>
                <DialogTitle className="text-2xl text-white">
                  Multiplayer
                </DialogTitle>
                <DialogDescription className="text-slate-400">
                  Crie uma sala ou veja as salas abertas.
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-6 pt-2 md:grid-cols-2">
                <form
                  onSubmit={createRoom}
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-5"
                >
                  <h3 className="mb-4 text-lg font-semibold text-white">
                    Criar sala
                  </h3>
                  <label
                    htmlFor="room-name"
                    className="mb-1.5 block text-sm font-medium text-slate-300"
                  >
                    Nome da sala
                  </label>
                  <input
                    id="room-name"
                    value={roomName}
                    onChange={(event) => setRoomName(event.target.value)}
                    required
                    maxLength={40}
                    placeholder="Ex.: Desafio de cores"
                    className="mb-4 h-10 w-full rounded-lg border border-white/10 bg-slate-900 px-3 text-sm text-white outline-none placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-sky-400"
                  />
                  <label
                    htmlFor="room-password"
                    className="mb-1.5 block text-sm font-medium text-slate-300"
                  >
                    Senha
                  </label>
                  <input
                    id="room-password"
                    type="password"
                    value={roomPassword}
                    onChange={(event) => setRoomPassword(event.target.value)}
                    autoComplete="new-password"
                    placeholder="Opcional"
                    className="mb-4 h-10 w-full rounded-lg border border-white/10 bg-slate-900 px-3 text-sm text-white outline-none placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-sky-400"
                  />
                  <label
                    htmlFor="room-max-players"
                    className="mb-1.5 block text-sm font-medium text-slate-300"
                  >
                    Máximo de jogadores
                  </label>
                  <input
                    id="room-max-players"
                    type="number"
                    min={2}
                    max={10}
                    value={maxPlayers}
                    onChange={(event) =>
                      setMaxPlayers(
                        Math.min(10, Math.max(2, Number(event.target.value))),
                      )
                    }
                    required
                    className="mb-5 h-10 w-full rounded-lg border border-white/10 bg-slate-900 px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-sky-400 px-4 py-2.5 font-semibold text-slate-950 transition hover:bg-sky-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                  >
                    Criar sala
                  </button>
                </form>

                <section
                  aria-labelledby="open-rooms-heading"
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-5"
                >
                  <h3
                    id="open-rooms-heading"
                    className="mb-4 text-lg font-semibold text-white"
                  >
                    Salas abertas
                  </h3>
                  <p className="mb-4 text-xs leading-5 text-slate-500">
                    Prévia local: as salas ainda não são compartilhadas com
                    outros jogadores.
                  </p>
                  {rooms.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-400">
                      Nenhuma sala aberta no momento.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {rooms.map((room) => (
                        <li
                          key={room.id}
                          className="flex items-center justify-between gap-4 rounded-lg border border-white/10 bg-slate-900/70 p-4"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-white">
                              {room.name}
                            </p>
                            <p className="mt-1 text-sm text-slate-400">
                              1 / {room.maxPlayers} jogadores
                              {room.hasPassword ? " · Com senha" : ""}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-md bg-sky-400/10 px-2.5 py-1 text-xs font-medium text-sky-200">
                            Aberta
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={isChallengeListOpen}
        onOpenChange={setIsChallengeListOpen}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto border-white/10 bg-slate-950 p-5 text-slate-100 sm:p-8">
          <DialogHeader>
            <DialogTitle className="text-2xl text-white">
              Todos os desafios
            </DialogTitle>
            <DialogDescription className="text-slate-400">
              Selecione um desafio para começar a jogar.
            </DialogDescription>
          </DialogHeader>
          {isChallengeListLoading ? (
            <p role="status" className="py-6 text-center text-slate-300">
              Carregando desafios...
            </p>
          ) : challengeListError ? (
            <p role="alert" className="rounded-lg bg-red-400/10 p-4 text-red-200">
              {challengeListError}
            </p>
          ) : challengeOptions.length === 0 ? (
            <p className="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-400">
              Nenhum desafio disponível.
            </p>
          ) : (
            <ul className="max-h-[60dvh] space-y-2 overflow-y-auto">
              {challengeOptions.map((option) => (
                <li key={option.id}>
                  <button
                    type="button"
                    onClick={() => selectChallenge(option)}
                    className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-4 py-3 text-left transition hover:border-sky-300/50 hover:bg-sky-300/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                  >
                    <span className="block font-medium text-white">
                      {getChallengeName(option)}
                    </span>
                    {option.description && (
                      <span className="mt-1 block text-sm text-slate-400">
                        {option.description}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
        <Header />
        <main className="flex-1 px-4 py-10 sm:px-8 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8">
          <p className="mb-2 text-sm font-semibold uppercase tracking-[0.2em] text-sky-300">
            Personalize a imagem
          </p>
          <h1>
            <Image
              src="/logos/acerte-cor-logo.png"
              alt="Acerte a Cor"
              width={240}
              height={160}
              className="h-auto w-48 sm:w-56"
              priority
            />
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400 sm:text-base">
            Escolha uma cor para substituir a cor original do logo. Os demais
            detalhes serão preservados.
          </p>
        </header>

        {isLoading ? (
          <p
            role="status"
            className="rounded-xl border border-white/10 bg-white/[0.04] p-6 text-slate-300"
          >
            Carregando desafio...
          </p>
        ) : loadError || !challenge ? (
          <div className="rounded-xl border border-red-400/30 bg-red-400/10 p-6">
            <p role="alert" className="text-red-200">
              {loadError ?? "Não foi possível carregar o desafio."}
            </p>
            <button
              type="button"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
              className="mt-4 rounded-lg bg-white px-4 py-2 font-semibold text-slate-900 transition hover:bg-slate-200"
            >
              Tentar novamente
            </button>
          </div>
        ) : (
          <section className="grid gap-5 md:grid-cols-[minmax(0,1fr)_360px]">
          <div
            className={`rounded-2xl border p-5 sm:p-7 ${
              isLightLogoBackground
                ? "border-slate-900/10 text-slate-900"
                : "border-white/10 bg-white/[0.04] text-slate-100"
            }`}
            style={
              logoBackground === "dark"
                ? undefined
                : {
                    backgroundColor:
                      logoBackground === "light" ? "#f8f7f2" : logoBackground,
                  }
            }
          >
            <div className="mb-5">
              <h2 className="font-semibold">{getChallengeName(challenge)}</h2>
              <p
                className={`mt-1 text-sm ${
                  isLightLogoBackground ? "text-slate-600" : "text-slate-400"
                }`}
              >
                Somente a cor marcada no desafio será substituída.
              </p>
            </div>
            <div className="relative flex min-h-64 items-center justify-center rounded-xl bg-[radial-gradient(circle,_rgba(255,255,255,0.08)_1px,_transparent_1px)] [background-size:16px_16px] p-4 sm:p-6">
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={
                  score === null
                    ? "Logo com os elementos marcados na cor selecionada"
                    : "Comparação enviada: metade esquerda com a cor selecionada e metade direita na imagem original"
                }
                className="h-auto w-full max-w-[500px]"
              />
              {score !== null && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-4 left-1/2 w-0.5 bg-white shadow-[0_0_4px_rgba(0,0,0,0.8)]"
                />
              )}
            </div>
          </div>

          <aside className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-7">
            <h2 className="font-semibold">Escolha uma cor</h2>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              Arraste no quadro ou ajuste o código HEX.
            </p>

            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm">
              <div
                role="group"
                aria-label="Seletor de saturação e brilho"
                tabIndex={0}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  updateFromSquare(event);
                }}
                onPointerMove={(event) => {
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                    updateFromSquare(event);
                  }
                }}
                onKeyDown={handleSquareKeyDown}
                className="relative aspect-[3/2] touch-none cursor-crosshair overflow-hidden rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                style={{
                  backgroundColor: `hsl(${pickerColor.hue} 100% 50%)`,
                }}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white to-transparent"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black to-transparent"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
                  style={{
                    left: `${pickerColor.saturation * 100}%`,
                    top: `${(1 - pickerColor.value) * 100}%`,
                    backgroundColor: color,
                  }}
                />
              </div>

              <div className="relative mt-4 h-6 rounded-full focus-within:ring-2 focus-within:ring-sky-500 focus-within:ring-offset-2">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 rounded-full"
                  style={{
                    background:
                      "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
                  }}
                />
                <span
                  className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
                  style={{
                    left: `${(pickerColor.hue / 360) * 100}%`,
                    backgroundColor: hsvToHex(
                      hue,
                      pickerColor.saturation,
                      pickerColor.value,
                    ),
                  }}
                />
                <input
                  type="range"
                  min="0"
                  max="360"
                  step="1"
                  value={pickerColor.hue}
                  onChange={(event) => {
                    const nextHue = Number(event.target.value);
                    setHue(nextHue);
                    updateColor(
                      hsvToHex(
                        nextHue,
                        pickerColor.saturation,
                        pickerColor.value,
                      ),
                    );
                  }}
                  aria-label="Matiz da cor"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>

              <label
                htmlFor="hex-color"
                className="mt-4 flex h-11 items-center gap-2 rounded-lg border border-slate-200 px-3 shadow-sm"
              >
                <span
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 rounded-full border border-black/10"
                  style={{ backgroundColor: color }}
                />
                <span className="text-sm text-slate-500">#</span>
                <input
                  id="hex-color"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={6}
                  value={hexInput}
                  onChange={(event) => {
                    const value = event.target.value
                      .replace(/[^0-9a-f]/gi, "")
                      .slice(0, 6)
                      .toUpperCase();
                    setHexInput(value);
                    setScore(null);
                    const normalized = normalizeHex(value);
                    if (normalized) setColor(normalized);
                  }}
                  onBlur={() => setHexInput(color.slice(1).toUpperCase())}
                  aria-label="Código hexadecimal da cor"
                  className="min-w-0 flex-1 bg-transparent font-mono text-sm uppercase outline-none"
                />
                <span className="rounded-md bg-slate-100 px-3 py-1.5 text-xs text-slate-600">
                  Hex
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={() =>
                setScore(calculateColorScore(color, challenge.original_color))
              }
              className="mt-5 w-full rounded-xl bg-sky-400 px-4 py-3 font-semibold text-slate-950 transition hover:bg-sky-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
            >
              Enviar
            </button>

            <button
              type="button"
              onClick={() => void openChallengeList()}
              className="mt-3 w-full rounded-xl border border-white/15 px-4 py-3 font-semibold text-slate-100 transition hover:border-sky-300/50 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
            >
              Listar todos
            </button>

            {score !== null && (
              <p
                role="status"
                className="mt-4 rounded-xl border border-white/10 bg-slate-900/70 px-4 py-3 text-center text-slate-200"
              >
                Sua pontuação:{" "}
                <strong className="text-xl text-white">{score}/100</strong>
              </p>
            )}
          </aside>
          </section>
        )}
      </div>
        </main>
      </div>
    </>
  );
}