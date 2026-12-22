# Stage 2: LLM-agent training report

2026-12-22T21:29:10.657Z · 240 complete personas (220 train / 20 held out) · 283 items

Answer distribution (1..5): 12.2%  24.5%  24.2%  29.5%  9.6%

## Pass 1: fit all items
Items failing (item-axis r < 0.15): 14
- q056 [auth] r=-0.60 · It is important that the government follows the majority opinion, even if it is wrong. (8v:39)
- q258 [military] r=-0.31 · Oppressed peoples have the right to engage in a violent uprising when all other options have been exhausted. (lv:9)
- q239 [military] r=-0.21 · Even when protesting an authoritarian government, violence is not acceptable. (8v:27)
- q217 [religion] r=-0.13 · Religious clothing should be banned from public. (9a:6.1.0)
- q269 [structure] r=-0.09 · Local governments give each region good representation of their views. (9a:0.3.2)
- q081 [auth] r=-0.08 · Elections are an effective way of showing government approval. (9a:1.2.0)
- q279 [structure] r=-0.07 · There is no need for local or regional governments. (9a:0.7.0)
- q087 [auth] r=-0.05 · Elections are a waste of resources. (9a:1.7.0)
- q074 [auth] r=0.06 · State schools are a bad idea because our state shouldn't be influencing our children. (sv:29)
- q162 [global] r=0.08 · Alliances are important for protecting a nation. (9a:2.3.1)
- q251 [military] r=0.08 · Lasting peace leads to prosperity. (9a:3.5.1)
- q254 [military] r=0.08 · Countries fall apart with constant war. (9a:3.6.2)
- q059 [auth] r=0.13 · Gun ownership should be prohibited for those without a valid reason. (8v:60)
- q245 [military] r=0.14 · Countries that violate human rights should be toppled. (9a:3.2.1)

## Pass 2: refit on 269 items

Strongest items after training (|weight| on primary axis):
- -2.66 [econ] The means of production, such as factories and farms, must be publicly owned.
- -2.61 [religion] Religion usually provides the truth.
- -2.52 [econ] From each according to his ability, to each according to his needs.
- -2.52 [econ] All industry and the bank should be nationalised.
- -2.51 [religion] I believe there is something after death.
- -2.50 [religion] I believe in a higher power.
- -2.48 [religion] Children should be educated in religious values.
- -2.46 [religion] Religion is beneficial for society.
- -2.45 [religion] Religions overall have a mostly positive effect and should remain influential in society.
- -2.36 [religion] Religion should play a role in government.

Weakest kept items:
- 0.39 [ecology] Humanity must return to the primitive ways of the past to overcome long-term climate issues.
- 0.38 [culture] Animals deserve certain universal rights.
- 0.34 [structure] It's a good idea to test a policy in one region rather than implementing it nationwide right away.
- 0.30 [econ] The government should not break up monopolies.
- 0.28 [culture] Minority populations should receive special legal protections.
- 0.23 [military] Diplomatic options should always be tried before war is even considered.
- 0.18 [culture] No cultures are superior to others.
- -0.10 [military] Wars do not need to be justified to other countries.

Items that learned a cross-loading > 0.3: 68
- [auth→econ 0.63] The government should be less involved in the day to day life of its citizens.
- [auth→econ -0.57] The police were not created to protect the people, but to uphold the status quo by force.
- [auth→military -0.56] Without democracy, a society is nothing.
- [culture→ecology 0.55] To chase progress at all costs is dangerous.
- [culture→ecology -0.51] Technological progress is usually good.
- [culture→ecology -0.51] Automation overall is extremely good for society.
- [auth→econ -0.50] Prisons are oppressive and antiquated institutions that need to be abolished.
- [auth→military -0.48] People should have the power to choose their leaders.
- [culture→ecology -0.48] A better world will come from automation, science, and technology.
- [culture→ecology 0.48] Minority populations should receive special legal protections.

## Axis correlations among agents
```
             econ   auth cultur global ecolog religi milita struct
econ         1.00  -0.31  -0.29  -0.49  -0.51  -0.36  -0.26  -0.01
auth        -0.31   1.00   0.75   0.77   0.24   0.62   0.79   0.68
culture     -0.29   0.75   1.00   0.79   0.20   0.86   0.44   0.18
global      -0.49   0.77   0.79   1.00   0.47   0.60   0.53   0.26
ecology     -0.51   0.24   0.20   0.47   1.00   0.10   0.07   0.04
religion    -0.36   0.62   0.86   0.60   0.10   1.00   0.40   0.15
military    -0.26   0.79   0.44   0.53   0.07   0.40   1.00   0.64
structure   -0.01   0.68   0.18   0.26   0.04   0.15   0.64   1.00
```

## Reference profiles (archetype means, θ in population SD)
```
                                 econ   auth cultur global ecolog religi milita struct
Social democrat                 -0.97   0.90   1.36   1.24   1.62   0.99   0.22  -0.23
Democratic socialist            -1.84   1.21   1.13   1.19   0.94   0.93   0.84   0.52
Marxist-Leninist                -2.52  -0.73   0.19   0.01  -1.23   1.44  -0.01  -1.71
Anarcho-communist               -1.29   2.32   1.07   0.85  -0.78   1.53   3.49   2.29
Anarcho-capitalist               2.25   2.02   0.85  -0.24  -3.33   0.70   3.03   2.13
Free-market libertarian          2.27   1.54   0.79  -0.30  -2.01   0.77   0.98   1.38
Christian democrat               1.06  -0.24  -0.05   0.18   0.85  -0.69  -0.51  -0.04
Religious conservative           0.90  -0.92  -1.39  -0.97  -0.17  -1.81  -0.51  -0.03
Islamist conservative            0.33  -1.12  -1.65  -0.49  -0.23  -2.25  -0.01  -0.38
Hindu nationalist                0.74  -1.05  -0.64  -1.30  -0.43  -1.11  -1.37  -1.18
Right-wing populist              0.54  -1.28  -0.93  -2.12  -0.68  -0.47  -1.52  -0.67
Left-wing populist              -2.18   0.60   0.46   0.12   0.37   0.50   0.15   0.38
Green ecologist                 -0.87   1.07   0.77   1.55   2.00   0.57   1.17   0.37
Degrowth eco-socialist          -2.07   1.50   0.84   1.42   1.87   1.30   1.46   1.03
Technocratic centrist            0.54   0.34   0.88   0.76   1.04   0.58  -0.36  -0.53
Progressive liberal             -0.94   1.53   1.72   1.71   1.39   1.15   0.50   0.20
Neoliberal globalist             1.71   0.51   1.19   1.45  -0.94   0.41  -0.18  -0.05
Developmental-state supporter   -0.06  -1.63  -0.10  -0.68  -1.03   0.38  -0.74  -2.00
Military nationalist             1.04  -1.44  -0.54  -1.68  -0.26  -0.07  -2.23  -1.33
Pacifist                        -0.76   1.27   0.60   1.05   0.79   0.52   2.60   0.70
Regionalist autonomist          -0.32   0.67   0.13   0.08  -0.03   0.25   0.50   2.42
Monarchist traditionalist        1.23  -1.21  -1.05  -1.21  -0.16  -1.25  -0.56  -0.81
Rural traditionalist             0.67  -0.71  -1.35  -1.38  -0.57  -0.71  -0.47   1.12
Techno-optimist                  0.10   0.65   1.85   1.13  -1.74   1.03   0.11  -0.18
Isolationist paleoconservative   0.96  -0.71  -1.65  -2.23  -0.37  -0.94  -0.17   1.03
Christian socialist             -1.39   0.23  -0.57   0.20   1.11  -1.14   0.11   0.23
Feminist activist               -1.20   1.35   1.54   1.53   1.42   1.37   0.81   0.34
Ultra-orthodox religious         0.43  -0.96  -1.78  -0.86  -0.27  -2.73   0.10  -0.08
Confucian communitarian          0.23  -1.13  -0.46  -0.11   0.51   0.00  -0.38  -0.88
Libertarian socialist           -1.39   1.90   1.07   0.93   0.17   1.15   1.59   1.76
Old-left union worker           -1.48  -0.33  -0.64  -0.80   0.66  -0.37  -0.52  -0.20
Liberal internationalist        -0.79   1.05   1.12   1.94   1.25   0.51   0.14  -0.53
Centralizing modernizer         -0.42  -0.99   0.90  -0.01  -0.41   0.53  -0.79  -2.91
Indigenous rights advocate      -1.07   1.30   0.16   0.88   1.73   0.71   1.07   1.94
Far-right ultranationalist       0.81  -2.32  -1.67  -2.73  -0.83  -0.80  -2.00  -1.88
Secular humanist                -0.02   1.27   1.96   1.07   0.58   2.21   0.12   0.03
Small business owner             1.13  -0.32  -0.22  -0.37  -0.68  -0.25  -0.25   0.40
Moderate centrist                0.29   0.20   0.40   0.27   0.03   0.29   0.05   0.05
Buddhist traditionalist          0.05  -0.04  -0.93  -0.03   1.59  -1.11   1.57   0.00
Law-and-order conservative       0.96  -1.76  -0.94  -1.24  -0.34  -0.40  -1.29  -1.04
```

## Held-out validation (20 agents never seen in training)
Truth = position from all 269 answers. Adaptive runs replay the agent's actual answers.
```
run                 avg q   RMSE   corr   per-axis RMSE (econ auth cult glob ecol reli mili stru)
prior fast           24.0  0.608  0.854   0.56 0.81 0.38 0.39 0.52 0.40 0.96 0.59
prior medium         48.0  0.485  0.917   0.42 0.54 0.47 0.43 0.48 0.26 0.68 0.50
prior deep           96.0  0.417  0.943   0.34 0.37 0.41 0.29 0.48 0.20 0.66 0.44
replay fast          21.0  0.395  0.935   0.42 0.39 0.41 0.42 0.37 0.44 0.37 0.33
replay medium        44.8  0.267  0.969   0.30 0.21 0.29 0.30 0.31 0.30 0.17 0.21
replay deep          96.0  0.149  0.990   0.22 0.14 0.13 0.16 0.18 0.14 0.10 0.07
```
