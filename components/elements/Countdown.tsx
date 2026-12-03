"use client";
import { useEffect, useState } from "react";
import Image from "next/image";

const msInSecond = 1000;
const msInMinute = 60 * msInSecond;
const msInHour = 60 * msInMinute;
const msInDay = 24 * msInHour;

interface TimeParts {
  days: string | number;
  hours: string | number;
  minutes: string | number;
  seconds: string | number;
}

const PLACEHOLDER_TIME_PARTS: TimeParts = {
  days: "--",
  hours: "--",
  minutes: "--",
  seconds: "--",
};

const getPartsOfTimeDuration = (duration: number): TimeParts => {
  const days = Math.floor(duration / msInDay);
  const hours = Math.floor((duration % msInDay) / msInHour);
  const minutes = Math.floor((duration % msInHour) / msInMinute);
  const seconds = Math.floor((duration % msInMinute) / msInSecond);

  return { days, hours, minutes, seconds };
};

interface CountdownProps {
  style?: number;
  eventDate: string;
}

function DefaultCountdown({ days, hours, minutes, seconds }: Readonly<TimeParts>) {
  return (
    <div className="timer">
      <div className="time-box">
        <span id="days1" className="time-value">
          {days}
        </span>
        <br />
        Days
      </div>
      <div className="space14" />
      <div className="time-box">
        <span id="hours1" className="time-value">
          {hours}
        </span>
        <br />
        Hours
      </div>
      <div className="space14" />
      <div className="time-box">
        <span id="minutes1" className="time-value">
          {minutes}
        </span>
        <br />
        Minutes
      </div>
      <div className="space14" />
      <div className="time-box" style={{ margin: "0 26px 0 0" }}>
        <span id="seconds1" className="time-value">
          {seconds}
        </span>
        <br />
        Seconds
      </div>
    </div>
  );
}

function StyleOneCountdown({ days, hours, minutes, seconds }: Readonly<TimeParts>) {
  return (
    <div className="timer">
      <div className="time-box">
        <span className="time-value">
          {days} <span>Days</span>
        </span>
      </div>
      <div className="time-box">
        <span className="time-value">
          {hours} <span>Hours</span>
        </span>
      </div>
      <div className="time-box">
        <span className="time-value">
          {minutes} <span>Minutes</span>
        </span>
      </div>
      <div className="time-box">
        <span className="time-value">
          {seconds} <span>Seconds</span>
        </span>
      </div>
    </div>
  );
}

function StyleTwoCountdown({ days, hours, minutes, seconds }: Readonly<TimeParts>) {
  const units = [
    { id: "days1", value: days, label: "DAYS", hasSpacer: true },
    { id: "hours1", value: hours, label: "Hours", hasSpacer: true },
    { id: "minutes1", value: minutes, label: "Minutes", hasSpacer: false },
    { id: "seconds1", value: seconds, label: "Seconds", hasSpacer: false },
  ];

  return (
    <div className="row">
      {units.map(({ id, value, label, hasSpacer }) => (
        <div key={id} className="col-lg-3 col-md-6">
          <div className="cta-counter-box">
            <Image src="/assets/img/elements/elements23.png" alt="" width={100} height={100} className="elements23 keyframe5" />
            <h2>
              <span id={id} className="time-value">
                {value} <span>{label}</span>
              </span>
            </h2>
          </div>
          {hasSpacer && <div className="space50 d-lg-none d-block" />}
        </div>
      ))}
    </div>
  );
}

function StyleThreeCountdown({ days, hours, minutes, seconds }: Readonly<TimeParts>) {
  return (
    <div className="timer2">
      <div className="time-box">
        <span id="days" className="time-value">
          {days} <span>DAYS</span>
        </span>
        <br />
      </div>
      <div className="space14" />
      <div className="time-box">
        <span id="hours" className="time-value">
          {hours} <span>Hours</span>
        </span>
        <br />
      </div>
      <div className="space14" />
      <div className="time-box">
        <span id="minutes" className="time-value">
          {minutes} <span>Minutes</span>
        </span>
        <br />
      </div>
      <div className="space14" />
      <div className="time-box" style={{ margin: "0 26px 0 0" }}>
        <span id="seconds" className="time-value">
          {seconds} <span>Seconds</span>
        </span>
        <br />
      </div>
    </div>
  );
}

export default function Countdown({ style, eventDate }: Readonly<CountdownProps>) {
  const eventTime = new Date(eventDate).getTime();
  const [timeDif, setTimeDif] = useState<number | null>(null);

  useEffect(() => {
    const updateTimeDifference = () => {
      const nextTimeDifference = Number.isFinite(eventTime) ? Math.max(0, eventTime - Date.now()) : 0;
      setTimeDif(nextTimeDifference);
      return nextTimeDifference;
    };

    if (updateTimeDifference() === 0) {
      return undefined;
    }

    const interval = setInterval(() => {
      if (updateTimeDifference() === 0) {
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [eventDate, eventTime]);

  if (timeDif === 0) {
    return null;
  }

  const timeParts = timeDif === null ? PLACEHOLDER_TIME_PARTS : getPartsOfTimeDuration(timeDif);

  if (!style) {
    return <DefaultCountdown {...timeParts} />;
  }
  if (style === 1) {
    return <StyleOneCountdown {...timeParts} />;
  }
  if (style === 2) {
    return <StyleTwoCountdown {...timeParts} />;
  }
  if (style === 3) {
    return <StyleThreeCountdown {...timeParts} />;
  }

  return null;
}
