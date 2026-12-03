// TỰ SINH bởi tools/build-assets.mjs + tools/build-kenney.mjs — đừng sửa tay.
// Nhân vật & chướng ngại vật: Kenney (CC0, www.kenney.nl). Còn lại: Gunner 1.
export const ASSETS = {
  "res": 2,
  "characters": {
    "player": {
      "variants": 6,
      "anims": {
        "idle": {
          "file": "gfx/player{i}_idle.png",
          "frameWidth": 78,
          "frameHeight": 120,
          "frames": 1,
          "fps": 1,
          "loop": true,
          "origin": {
            "x": 0.4921,
            "y": 0.4977
          }
        },
        "walk": {
          "file": "gfx/player{i}_walk.png",
          "frameWidth": 87,
          "frameHeight": 123,
          "frames": 8,
          "fps": 14,
          "loop": true,
          "origin": {
            "x": 0.5419,
            "y": 0.5034
          }
        },
        "walkLeft": {
          "file": "gfx/player{i}_walkLeft.png",
          "frameWidth": 87,
          "frameHeight": 123,
          "frames": 8,
          "fps": 14,
          "loop": true,
          "origin": {
            "x": 0.4475,
            "y": 0.5034
          }
        },
        "death": {
          "file": "gfx/player{i}_death.png",
          "frameWidth": 109,
          "frameHeight": 123,
          "frames": 3,
          "fps": 8,
          "loop": false,
          "origin": {
            "x": 0.4977,
            "y": 0.5078
          }
        },
        "roll": {
          "file": "gfx/player{i}_roll.png",
          "frameWidth": 73,
          "frameHeight": 101,
          "frames": 1,
          "fps": 1,
          "loop": true,
          "origin": {
            "x": 0.5184,
            "y": 0.3963
          }
        },
        "emote0": {
          "file": "gfx/player{i}_emote0.png",
          "frameWidth": 91,
          "frameHeight": 129,
          "frames": 2,
          "fps": 6,
          "loop": true,
          "origin": {
            "x": 0.488,
            "y": 0.5266
          }
        },
        "emote1": {
          "file": "gfx/player{i}_emote1.png",
          "frameWidth": 107,
          "frameHeight": 127,
          "frames": 2,
          "fps": 5,
          "loop": true,
          "origin": {
            "x": 0.4968,
            "y": 0.522
          }
        },
        "emote2": {
          "file": "gfx/player{i}_emote2.png",
          "frameWidth": 97,
          "frameHeight": 122,
          "frames": 2,
          "fps": 4,
          "loop": true,
          "origin": {
            "x": 0.4465,
            "y": 0.503
          }
        },
        "emote3": {
          "file": "gfx/player{i}_emote3.png",
          "frameWidth": 105,
          "frameHeight": 99,
          "frames": 1,
          "fps": 1,
          "loop": true,
          "origin": {
            "x": 0.4907,
            "y": 0.3822
          }
        }
      }
    },
    "grunt": {
      "variants": 1,
      "anims": {
        "idle": {
          "file": "gfx/grunt_idle.png",
          "frameWidth": 70,
          "frameHeight": 104,
          "frames": 2,
          "fps": 2,
          "loop": true,
          "origin": {
            "x": 0.4943,
            "y": 0.4976
          }
        },
        "walk": {
          "file": "gfx/grunt_walk.png",
          "frameWidth": 78,
          "frameHeight": 106,
          "frames": 8,
          "fps": 12,
          "loop": true,
          "origin": {
            "x": 0.5378,
            "y": 0.5021
          }
        },
        "death": {
          "file": "gfx/grunt_death.png",
          "frameWidth": 98,
          "frameHeight": 111,
          "frames": 3,
          "fps": 10,
          "loop": false,
          "origin": {
            "x": 0.4931,
            "y": 0.5237
          }
        }
      }
    },
    "shooter": {
      "variants": 1,
      "anims": {
        "fly": {
          "file": "gfx/shooter_fly.png",
          "frameWidth": 91,
          "frameHeight": 72,
          "frames": 2,
          "fps": 12,
          "loop": true,
          "origin": {
            "x": 0.4933,
            "y": 0.4946
          }
        },
        "death": {
          "file": "gfx/shooter_death.png",
          "frameWidth": 83,
          "frameHeight": 72,
          "frames": 1,
          "fps": 4,
          "loop": false,
          "origin": {
            "x": 0.4942,
            "y": 0.4946
          }
        }
      }
    },
    "boss": {
      "variants": 1,
      "anims": {
        "walk": {
          "file": "gfx/boss_walk.png",
          "frameWidth": 174,
          "frameHeight": 240,
          "frames": 8,
          "fps": 10,
          "loop": true,
          "origin": {
            "x": 0.4964,
            "y": 0.4976
          }
        },
        "roll": {
          "file": "gfx/boss_roll.png",
          "frameWidth": 221,
          "frameHeight": 243,
          "frames": 3,
          "fps": 14,
          "loop": true,
          "origin": {
            "x": 0.4579,
            "y": 0.5009
          }
        },
        "windup": {
          "file": "gfx/boss_windup.png",
          "frameWidth": 211,
          "frameHeight": 240,
          "frames": 2,
          "fps": 8,
          "loop": true,
          "origin": {
            "x": 0.4742,
            "y": 0.4976
          }
        },
        "cast": {
          "file": "gfx/boss_cast.png",
          "frameWidth": 183,
          "frameHeight": 251,
          "frames": 2,
          "fps": 6,
          "loop": true,
          "origin": {
            "x": 0.4408,
            "y": 0.5167
          }
        },
        "death": {
          "file": "gfx/boss_death.png",
          "frameWidth": 221,
          "frameHeight": 252,
          "frames": 3,
          "fps": 6,
          "loop": false,
          "origin": {
            "x": 0.4579,
            "y": 0.5192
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
    },
    "frog": {
      "variants": 1,
      "anims": {
        "idle": {
          "file": "gfx/frog_idle.png",
          "frameWidth": 92,
          "frameHeight": 64,
          "frames": 1,
          "fps": 1,
          "loop": true,
          "origin": {
            "x": 0.4948,
            "y": 0.4934
          }
        },
        "leap": {
          "file": "gfx/frog_leap.png",
          "frameWidth": 97,
          "frameHeight": 86,
          "frames": 1,
          "fps": 1,
          "loop": true,
          "origin": {
            "x": 0.4954,
            "y": 0.6227
          }
        },
        "death": {
          "file": "gfx/frog_death.png",
          "frameWidth": 97,
          "frameHeight": 86,
          "frames": 1,
          "fps": 1,
          "loop": false,
          "origin": {
            "x": 0.4954,
            "y": 0.6227
          }
        }
      }
    },
    "snail": {
      "variants": 1,
      "anims": {
        "walk": {
          "file": "gfx/snail_walk.png",
          "frameWidth": 96,
          "frameHeight": 64,
          "frames": 2,
          "fps": 4,
          "loop": true,
          "origin": {
            "x": 0.4939,
            "y": 0.4935
          }
        },
        "shell": {
          "file": "gfx/snail_shell.png",
          "frameWidth": 69,
          "frameHeight": 58,
          "frames": 1,
          "fps": 1,
          "loop": true,
          "origin": {
            "x": 0.494,
            "y": 0.4296
          }
        },
        "death": {
          "file": "gfx/snail_death.png",
          "frameWidth": 69,
          "frameHeight": 58,
          "frames": 1,
          "fps": 1,
          "loop": false,
          "origin": {
            "x": 0.494,
            "y": 0.4296
          }
        }
      }
    },
    "slime": {
      "variants": 1,
      "anims": {
        "walk": {
          "file": "gfx/slime_walk.png",
          "frameWidth": 105,
          "frameHeight": 64,
          "frames": 2,
          "fps": 5,
          "loop": true,
          "origin": {
            "x": 0.4937,
            "y": 0.4924
          }
        },
        "death": {
          "file": "gfx/slime_death.png",
          "frameWidth": 103,
          "frameHeight": 64,
          "frames": 2,
          "fps": 8,
          "loop": false,
          "origin": {
            "x": 0.4939,
            "y": 0.4924
          }
        }
      }
    },
    "slimelet": {
      "variants": 1,
      "anims": {
        "walk": {
          "file": "gfx/slimelet_walk.png",
          "frameWidth": 65,
          "frameHeight": 40,
          "frames": 2,
          "fps": 8,
          "loop": true,
          "origin": {
            "x": 0.4908,
            "y": 0.4927
          }
        },
        "death": {
          "file": "gfx/slimelet_death.png",
          "frameWidth": 64,
          "frameHeight": 40,
          "frames": 2,
          "fps": 10,
          "loop": false,
          "origin": {
            "x": 0.4894,
            "y": 0.4927
          }
        }
      }
    }
  },
  "images": {
    "weapon": {
      "file": "gfx/weapon.png",
      "width": 96,
      "height": 48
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
      "height": 137
    },
    "rock2": {
      "file": "gfx/rock2.png",
      "width": 240,
      "height": 144
    },
    "rock3": {
      "file": "gfx/rock3.png",
      "width": 200,
      "height": 200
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
    },
    "cactus": {
      "file": "gfx/cactus.png",
      "width": 173,
      "height": 240
    },
    "crateTnt": {
      "file": "gfx/crateTnt.png",
      "width": 200,
      "height": 200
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
