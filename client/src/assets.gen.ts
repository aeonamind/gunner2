// TỰ SINH bởi tools/build-assets.mjs — đừng sửa tay. Chạy lại: npm run assets -- <Assets Gunner 1>
export const ASSETS = {
  "res": 2,
  "characters": {
    "player": {
      "variants": 6,
      "anims": {
        "idle": {
          "file": "gfx/player{i}_idle.png",
          "frameWidth": 95,
          "frameHeight": 120,
          "frames": 6,
          "fps": 8,
          "loop": true,
          "origin": {
            "x": 0.4964,
            "y": 0.4993
          }
        },
        "walk": {
          "file": "gfx/player{i}_walk.png",
          "frameWidth": 96,
          "frameHeight": 126,
          "frames": 8,
          "fps": 14,
          "loop": true,
          "origin": {
            "x": 0.505,
            "y": 0.5202
          }
        },
        "walkLeft": {
          "file": "gfx/player{i}_walkLeft.png",
          "frameWidth": 96,
          "frameHeight": 126,
          "frames": 8,
          "fps": 14,
          "loop": true,
          "origin": {
            "x": 0.5068,
            "y": 0.5202
          }
        },
        "death": {
          "file": "gfx/player{i}_death.png",
          "frameWidth": 142,
          "frameHeight": 280,
          "frames": 10,
          "fps": 16,
          "loop": false,
          "origin": {
            "x": 0.6122,
            "y": 0.6709
          }
        }
      }
    },
    "grunt": {
      "variants": 1,
      "anims": {
        "idle": {
          "file": "gfx/grunt_idle.png",
          "frameWidth": 88,
          "frameHeight": 96,
          "frames": 6,
          "fps": 8,
          "loop": true,
          "origin": {
            "x": 0.4986,
            "y": 0.4992
          }
        },
        "walk": {
          "file": "gfx/grunt_walk.png",
          "frameWidth": 87,
          "frameHeight": 103,
          "frames": 8,
          "fps": 14,
          "loop": true,
          "origin": {
            "x": 0.4851,
            "y": 0.529
          }
        },
        "death": {
          "file": "gfx/grunt_death.png",
          "frameWidth": 136,
          "frameHeight": 262,
          "frames": 10,
          "fps": 20,
          "loop": false,
          "origin": {
            "x": 0.6558,
            "y": 0.7134
          }
        }
      }
    },
    "shooter": {
      "variants": 1,
      "anims": {
        "fly": {
          "file": "gfx/shooter_fly.png",
          "frameWidth": 80,
          "frameHeight": 92,
          "frames": 5,
          "fps": 12,
          "loop": true,
          "origin": {
            "x": 0.499,
            "y": 0.4995
          }
        },
        "death": {
          "file": "gfx/shooter_death.png",
          "frameWidth": 56,
          "frameHeight": 50,
          "frames": 4,
          "fps": 10,
          "loop": false,
          "origin": {
            "x": 0.5198,
            "y": 0.8127
          }
        }
      }
    },
    "boss": {
      "variants": 1,
      "anims": {
        "walk": {
          "file": "gfx/boss_walk.png",
          "frameWidth": 257,
          "frameHeight": 240,
          "frames": 8,
          "fps": 12,
          "loop": true,
          "origin": {
            "x": 0.4989,
            "y": 0.4992
          }
        },
        "roll": {
          "file": "gfx/boss_roll.png",
          "frameWidth": 262,
          "frameHeight": 249,
          "frames": 5,
          "fps": 18,
          "loop": true,
          "origin": {
            "x": 0.4908,
            "y": 0.3961
          }
        },
        "windup": {
          "file": "gfx/boss_windup.png",
          "frameWidth": 349,
          "frameHeight": 268,
          "frames": 8,
          "fps": 12,
          "loop": true,
          "origin": {
            "x": 0.4595,
            "y": 0.5207
          }
        },
        "cast": {
          "file": "gfx/boss_cast.png",
          "frameWidth": 331,
          "frameHeight": 264,
          "frames": 3,
          "fps": 8,
          "loop": true,
          "origin": {
            "x": 0.5485,
            "y": 0.5438
          }
        },
        "death": {
          "file": "gfx/boss_death.png",
          "frameWidth": 324,
          "frameHeight": 653,
          "frames": 10,
          "fps": 14,
          "loop": false,
          "origin": {
            "x": 0.6179,
            "y": 0.6825
          }
        }
      }
    },
    "xsign": {
      "variants": 1,
      "anims": {
        "x": {
          "file": "gfx/xsign_x.png",
          "frameWidth": 105,
          "frameHeight": 84,
          "frames": 5,
          "fps": 10,
          "loop": false,
          "origin": {
            "x": 0.4984,
            "y": 0.498
          }
        }
      }
    },
    "explosion": {
      "variants": 1,
      "anims": {
        "boom": {
          "file": "gfx/explosion_boom.png",
          "frameWidth": 90,
          "frameHeight": 84,
          "frames": 6,
          "fps": 24,
          "loop": false,
          "origin": {
            "x": 0.4825,
            "y": 0.483
          }
        }
      }
    }
  },
  "images": {
    "weapon": {
      "file": "gfx/weapon.png",
      "width": 96,
      "height": 47
    },
    "bullet": {
      "file": "gfx/bullet.png",
      "width": 36,
      "height": 36
    },
    "muzzle": {
      "file": "gfx/muzzle.png",
      "width": 60,
      "height": 43
    },
    "rock1": {
      "file": "gfx/rock1.png",
      "width": 240,
      "height": 139
    },
    "rock2": {
      "file": "gfx/rock2.png",
      "width": 240,
      "height": 188
    },
    "rock3": {
      "file": "gfx/rock3.png",
      "width": 240,
      "height": 154
    },
    "groundSpots": {
      "file": "gfx/groundSpots.png",
      "width": 1024,
      "height": 1024
    },
    "groundBlob": {
      "file": "gfx/groundBlob.png",
      "width": 440,
      "height": 424
    }
  },
  "sounds": {
    "shot": "sfx/shot.wav",
    "enemyDeath": "sfx/enemyDeath.wav",
    "impact": "sfx/impact.mp3",
    "gameOver": "sfx/gameOver.wav",
    "explosion": "sfx/explosion.wav",
    "enemyShot": "sfx/enemyShot.mp3"
  }
} as const;
