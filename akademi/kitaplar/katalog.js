// Okulun hazır piyano kitapları. Sunucu açılışta bunları Kitaplık'a kendisi ekler (eserler ve PDF sayfalarıyla).
// Yeni kitap: PDF'i bu klasöre koyun, aşağıya bir kayıt ekleyin. Satır biçimi: "Eser adı ; sayfa" ya da "Eser adı ; 14-15" (PDF sayfası).
// Yönetici bir kitabı Kitaplık'tan silerse yeniden eklenmez.
export default [
  { key: "ilk-parcalar", file: "01_First_Pieces_Ilk_Parcalar.pdf", title: "İlk Parçalar (First Pieces)", branch: 'Piyano', pieces: `
1. Chopsticks ; 3
2. Down by the Station ; 4
3. Au clair de la lune ; 5
4. Hot Cross Buns ; 6
5. Mary Had a Little Lamb ; 7
6. Rain, Rain, Go Away ; 8
7. Jingle Bells ; 9
8. Do, do, l'enfant do ; 10
9. Sweetly Sings the Donkey ; 11
10. Bullock Cart ; 12
11. Pop! Goes the Weasel ; 13
12. We Three Kings ; 14
13. Shabbat Shalom ; 15
14. Camptown Races ; 16` },
  { key: "primer-level", file: "02_Primer_Level_Baslangic_Parcalari.pdf", title: "Primer Level · Başlangıç Parçaları", branch: 'Piyano', pieces: `
1. Yankee Doodle ; 3
2. London Bridge ; 4
3. Five Fat Turkeys Are We ; 5
4. Happy Birthday to You ; 6
5. Va, pensiero ; 7
6. There's a Hole in the Bucket ; 8
7. La Bamba ; 9
8. The Chimes ; 10
9. Gray Squirrel ; 11
10. Clementine / Found a Peanut ; 12
11. Amazing Grace ; 13
12. Ode to Joy ; 14
13. In the Field Stood a Birch Tree ; 15
14. Oh, When the Saints ; 16
15. Alouette ; 17
16. There Were Three Jolly Fishermen ; 18
17. Frère Jacques ; 19
18. Bahay Kubo (My Palm Leaf Hut) ; 20
19. Beethoven 5. Senfoni teması ; 21
20. Bingo ; 22
21. Turkey in the Straw ; 23
22. Al canto del cucù ; 24
23. Banks of the Ohio ; 25` },
  { key: "level-one", file: "03_Level_One_Birinci_Seviye.pdf", title: "Level One · Birinci Seviye", branch: 'Piyano', pieces: `
1. Savez-vous planter les choux? ; 3
2. The Rooster Crows ; 4-5
3. As the Hearse Goes By ; 6
4. Oh, When the Saints ; 7
5. Do Your Ears Hang Low? ; 8
6. The Bullock Cart ; 9
7. Jolly Old St. Nicholas ; 10
8. Go Tell Aunt Rhody ; 11
9. Lazy Mary ; 12
10. Lightly Row ; 13
11. Largo (Yeni Dünya Senfonisi) ; 14
12. Believe Me If All Those Endearing Young Charms ; 15
13. A Ram Sam Sam ; 16
14. Jingle Bells ; 17
15. A-Tisket, A-Tasket ; 18
16. Do, do, l'enfant do ; 19
17. Skip to My Lou ; 20
18. Ainsi font, font, font ; 21
19. Hey! Hey! Come Out and Play ; 22
20. Für Elise ; 23` },
  { key: "sightbasics-1", file: "04_SightBasics_Part_1.pdf", title: "SightBasics · Part 1 (İlk Adımlar)", branch: 'Piyano', pieces: `
1-1 CCCC ; 6-7
2-1 The Jingle Bells Rhythm ; 8-9
3-1 Rocking ; 10-11
4-1 Mary Had a Little Lamb (First Four Bars) ; 12
5-1 A Breath ; 13-14
6-1 Call and Echo ; 15
6-2 Au clair de la lune ; 16
7-1 Hop ; 17
8-1 Up and Down ; 18
9-1 The Left Hand Finds B ; 19
10-1 Three Notes for the Left Hand ; 20
11-1 Long Notes ; 21
12-1 Both Hands, Slowly ; 22
12-2 A Song by Moonlight ; 23
12-3 Left Hand Sings Alone ; 24
13-1 Counting Rests ; 25
14-1 Softly ; 26
15-1 Loud and Soft ; 27
16-1 A Steady Left Hand ; 28
17-1 Reaching for F ; 29
18-1 Up to G ; 30
19-1 The Big Jump ; 31-32
20-1 Same Shape, New Place ; 33
21-1 A Walking Left Hand ; 34
21-2 Walking Along ; 35
21-3 Right Hand Sings Alone ; 36
22-1 G for the Left Hand ; 37
22-2 Mary Had a Little Lamb ; 38
23-1 F for the Left Hand ; 39
23-2 Lightly Row ; 40
24-1 Smoothly ; 41
25-1 Up to A ; 42
26-1 Reaching B ; 43
26-2 Ode to Joy ; 44
27-1 Moving the Hand ; 45
27-2 Two Positions ; 46
27-3 Twinkle, Twinkle, Little Star ; 47
28-1 A Half Rest ; 48-49
29-1 The Left Hand Moves Down ; 50
29-2 The Left Hand Down Low ; 51
30-1 The Waltz Begins ; 52
31-1 Three Beats Long ; 53
32-1 The Repeat Sign ; 54-56
33-1 Two Notes at Once ; 57
33-2 A Song in Two-Note Chords ; 58
34-1 E for the Left Hand ; 59
34-2 A Gentle Waltz ; 60
35-1 D for the Left Hand ; 61
36-1 Eighth Notes ; 62-63
37-1 C for the Left Hand ; 64
37-2 A Swaying Waltz ; 65
38-1 A March in Two ; 66
38-2 A Lively Two-Beat Tune ; 67
39-1 A Flow of Eighths ; 68-69
39-2 Running Water ; 70
40-1 Bouncing ; 71-72
41-1 Tied Notes ; 73
42-1 High C ; 74
43-1 The Sound of Three ; 75-76
43-2 Singing in Chords ; 77
44-1 Up to High D ; 78
45-1 High E ; 79
46-1 A Song in A Minor ; 80-81
47-1 The High Register ; 82
48-1 High G ; 83
49-1 The Sharp Note ; 84
50-1 High A ; 85
51-1 A Wavering Note ; 86
52-1 High B ; 87
53-1 Back to Natural ; 88-89
54-1 The Highest C ; 90
55-1 The Low B ; 91-92
56-1 The Left Hand Reaches D ; 93-94
57-1 Long-Short, Long-Short ; 95-96
57-2 Jingle Bells ; 97
57-3 Amazing Grace (the first half) ; 98
58-1 A Tiny Rest ; 99-101
58-2 London Bridge ; 102
58-3 O du lieber Augustin ; 103
59-1 Moderately Loud ; 104
60-1 The Octave Leap ; 105
60-2 A Song of Octaves ; 106
61-1 Growing Louder ; 107-108
62-1 Fading Away ; 109-110
63-1 Hold and Rest ; 111-112
64-1 C-E-G-E ; 113-114
64-2 Flowing Left Hand ; 115
64-3 Brahms' Lullaby ; 116-117
65-1 The Rocking Boat ; 118-119
65-2 Row, Row, Row Your Boat ; 120
66-1 Quick Three ; 121
66-2 Spinning Round ; 122
67-1 Strong Starts ; 123-124
68-1 Thumb Under ; 125-126
68-2 Left-Hand Crossing ; 127
69-1 F Sharp ; 128-129
70-1 A Bass Leaning into G ; 130
71-1 Beginning in G Major ; 131-132
71-2 A Morning in G Major ; 133
72-1 Three Chords ; 134-135
72-2 Three Chords in G Major ; 136
73-1 B Flat ; 137
74-1 A Climbing Bass ; 138-139
75-1 Beginning in F Major ; 140
75-2 Spinning in F ; 141
75-3 Frère Jacques ; 142
76-1 The C Major Scale ; 143
76-2 Left-Hand Scale ; 144
76-3 The First Noel ; 145
77-1 March and Song ; 146-147
77-2 Waltz (oom-pah-pah bass) ; 148
78-1 Sunlit Path ; 149-150
78-2 Staircase ; 151-152
79-1 Mountain Echo ; 153-154
79-2 Für Elise (the opening, simplified) ; 155
80-1 A Waltz in Long Phrases ; 156
80-2 Surprise Symphony (in G) ; 157
81-1 Cradle Song ; 158
81-2 Twinkle, Twinkle (broken-chord bass) ; 159
82-1 Waltz with Accents ; 160
82-2 Minuet (simplified, moved to C) ; 161
83-1 Passing the Scale ; 162-163
83-2 The Notes of G Major, D to D ; 164-165
83-3 Greensleeves (simplified) ; 166
84-1 Prelude in C (Bach, simplified) ; 167
84-2 Etude in C ; 168
84-3 Etude in G ; 169
84-4 Canon (Pachelbel, in C, simplified) ; 170-171
84-5 Barcarolle ; 172
84-6 Sonata K.545, first movement (Mozart, the opening) ; 173` },
  { key: "beyer-101", file: "05_Beyer_Op_101.pdf", title: "Beyer · Op. 101 Vorschule", branch: 'Piyano', pieces: `
Müzik bilgisi (notalar, değerler, işaretler) ; 4-7
Parmak alıştırmaları (sağ el, sol el, iki el) ; 8-9
No.1 Tema ve 12 varyasyon (üç el, öğrenci sağ el) ; 10-14
No.2 Tema ve 8 varyasyon (üç el, öğrenci sol el) ; 15-17
No.3 ; 18-19
No.4 ; 18-19
No.5 ; 18-19
No.6 ; 18-19
No.7 ; 18-19
No.8 ; 20-21
No.9 ; 20-21
No.10 Kinderlied ; 22-23
No.11 Der Kuckuck ; 22-23
No.12 ; 24
No.13 ; 24
No.14 ; 24
No.15 ; 24
No.16 ; 25
No.17 ; 25
No.18 ; 25
No.19 ; 26
No.20 ; 26
No.21 ; 26
No.22 ; 26-27
No.23 ; 27
No.24 Kinderlied ; 27
No.25 ; 27
No.26 ; 28
No.27 ; 28
No.28 ; 28
No.29 ; 29
No.30 ; 29
No.31 ; 29
No.32 ; 30-31
No.33 ; 30-31
No.34 ; 30-31
No.35 ; 32
No.36 ; 32
No.37 ; 32
No.38 Kinderlied ; 33
No.39 ; 33
No.40 ; 33
No.41 ; 34-35
No.42 ; 34-35
No.43 ; 34-35
No.44 ; 36-37
No.45 ; 38
No.46 ; 38
No.47 Kinderlied ; 39
No.48 ; 39
No.49 Volkslied ; 39
No.50 ; 40-41
No.51 ; 40-41
No.52 ; 41
No.53 ; 41
No.54 ; 41
No.55 ; 42
No.56 ; 42
No.57 ; 42
No.58 Abendlied ; 43
No.59 ; 43
No.60 ; 44
No.61 ; 44
No.62 ; 45
No.63 Kinderlied ; 46-47
No.64 Oh! Susanna ; 46-47
No.65 ; 48
No.66 ; 49
No.67 ; 49
No.68 ; 50
No.69 ; 50
No.70 ; 50
No.71 ; 51
No.72 ; 51
No.73 Volkslied ; 51
No.74 ; 52
No.75 ; 53
No.76 ; 53
No.77 ; 54
No.78 Long, Long Ago ; 54-55
No.79 Volkslied ; 55
No.80 ; 56
No.81 ; 56-57
No.82 ; 58
No.83 ; 58-59
No.84 ; 59
No.85 Schweizer Volkslied ; 59
No.86 ; 60-61
No.87 ; 60-61
No.88 ; 62
No.89 ; 62-63
No.90 ; 63
No.91 ; 64
No.92 Volkslied ; 65
No.93 Rus halk şarkısı ; 65
No.94 ; 66
No.95 Altdeutsches Volkslied ; 66-67
No.96 ; 67
No.97 ; 68
No.98 ; 68
No.99 Volkslied ; 69
No.100 ; 69
No.101 ; 70-71
No.102 ; 71
No.103 Volkslied ; 72
No.104 Fransız halk şarkısı ; 72
No.105 Home, Sweet Home ; 72-73
No.106 Volkslied ; 73
No.107 Susani, susani ; 73
Kromatik gamlar ; 74-75
No.108 ; 75
No.109 ; 76
Ek: parmak alıştırmaları ; 77-83
24 majör ve minör gam ; 84-88` },
  { key: "czerny-599", file: "06_Czerny_Op_599.pdf", title: "Czerny · Op. 599 Erster Lehrmeister", branch: 'Piyano', pieces: `
No.1 ; 3
No.2 ; 3
No.3 ; 4
No.4 ; 4
No.5 ; 4
No.6 ; 5
No.7 ; 5
No.8 ; 5
No.9 ; 5
No.10 ; 5
No.11 ; 6
No.12 ; 6
No.13 ; 7
No.14 ; 7
No.15 ; 8
No.16 ; 8-9
No.17 ; 9
No.18 ; 10
No.19 ; 11
No.20 ; 11
No.21 ; 12
No.22 ; 12
No.23 ; 12-13
No.24 ; 13
No.25 ; 13
No.26 ; 14
No.27 ; 14
No.28 ; 14-15
No.29 ; 15
No.30 ; 16
No.31 ; 16
No.32 ; 17
No.33 ; 17
No.34 ; 18
No.35 ; 18
No.36 ; 18-19
No.37 ; 19
No.38 ; 19
No.39 ; 20
No.40 ; 20
No.41 ; 21
No.42 ; 21
No.43 ; 22
No.44 ; 22-23
No.45 ; 23
No.46 ; 24
No.47 ; 24
No.48 ; 25
No.49 ; 25
No.50 ; 26
No.51 ; 26
No.52 ; 27
No.53 ; 27
No.54 ; 27
No.55 ; 28
No.56 ; 28-29
No.57 ; 29
No.58 ; 30
No.59 ; 30-31
No.60 ; 31
No.61 ; 32
No.62 ; 33
No.63 ; 34
No.64 ; 34-35
No.65 ; 35
No.66 ; 36
No.67 ; 36-37
No.68 ; 37
No.69 ; 38
No.70 ; 38-39
No.71 ; 39
No.72 ; 40
No.73 ; 40
No.74 ; 41
No.75 ; 41
No.76 ; 42
No.77 ; 42
No.78 ; 43
No.79 ; 43
No.80 ; 44
No.81 ; 45
No.82 ; 46
No.83 ; 46-47
No.84 ; 47
No.85 ; 48
No.86 ; 48-49
No.87 ; 49
No.88 ; 50
No.89 ; 50
No.90 ; 51
No.91 ; 51
No.92 ; 52
No.93 ; 52-53
No.94 ; 53
No.95 ; 53
No.96 ; 54
No.97 ; 54-55
No.98 ; 55
No.99 ; 56
No.100 ; 56` },
  { key: "burgmuller-100", file: "07_Burgmuller_Op_100.pdf", title: "Burgmüller · Op. 100 – 25 Kolay Etüt", branch: 'Piyano', pieces: `
No.1 La candeur ; 4
No.2 Arabesque ; 5
No.3 Pastorale ; 6
No.4 Petite réunion ; 7
No.5 Innocence ; 8
No.6 Progrès ; 9
No.7 Courant limpide ; 10
No.8 La gracieuse ; 11
No.9 La chasse ; 12-13
No.10 Tendre fleur ; 14
No.11 La bergeronette ; 15
No.12 Adieu ; 16-17
No.13 Consolation ; 18-19
No.14 La styrienne ; 20-21
No.15 Ballade ; 22-23
No.16 Douce plainte ; 24
No.17 Babillarde ; 25
No.18 Inquiétude ; 26
No.19 Ave Maria ; 27
No.20 Tarentelle ; 28-29
No.21 Harmonie des anges ; 30-31
No.22 Barcarolle ; 32-33
No.23 Retour ; 34-35
No.24 L'hirondelle ; 36-37
No.25 La chevaleresque ; 38-39` },
  { key: "hanon", file: "08_Hanon_60_Egzersiz.pdf", title: "Hanon · Virtüöz Piyanist – 60 Egzersiz", branch: 'Piyano', pieces: `
Hanon No.1 ; 1-2
Hanon No.2 ; 2
Hanon No.3 ; 3
Hanon No.4 ; 4
Hanon No.5 ; 5
Hanon No.6 ; 6
Hanon No.7 ; 7
Hanon No.8 ; 8
Hanon No.9 ; 9
Hanon No.10 ; 10
Hanon No.11 ; 11
Hanon No.12 ; 12
Hanon No.13 ; 13
Hanon No.14 ; 14
Hanon No.15 ; 15
Hanon No.16 ; 16
Hanon No.17 ; 17
Hanon No.18 ; 18
Hanon No.19 ; 19
Hanon No.20 ; 20
Hanon No.21 ; 21-22
Hanon No.22 ; 23-24
Hanon No.23 ; 25-26
Hanon No.24 ; 27-28
Hanon No.25 ; 29-30
Hanon No.26 ; 31-32
Hanon No.27 ; 33-34
Hanon No.28 ; 35-36
Hanon No.29 ; 37-38
Hanon No.30 ; 39-40
Hanon No.31 ; 41-42
Hanon No.32 ; 42
Hanon No.33 ; 43
Hanon No.34 ; 44
Hanon No.35 ; 45
Hanon No.36 ; 46
Hanon No.37 ; 46
Hanon No.38 ; 47-48
Hanon No.39 (24 tonda gamlar) ; 49-60
Hanon No.40 (Kromatik gamlar) ; 61-63
Hanon No.41 (Arpejler, 24 ton) ; 64-67
Hanon No.42 ; 68-69
Hanon No.43 ; 69-70
Hanon No.44 ; 71-72
Hanon No.45 ; 73-74
Hanon No.46 (Tril) ; 75-76
Hanon No.47 ; 77
Hanon No.48 (Bilek egzersizi) ; 78-79
Hanon No.49 ; 80
Hanon No.50 (Legato üçlüler) ; 81-82
Hanon No.51 (Oktav hazırlık) ; 83-85
Hanon No.52 (Üçlü aralıklarla gamlar) ; 86-90
Hanon No.53 (Oktav gamlar, 24 ton) ; 91-94
Hanon No.54 ; 95-96
Hanon No.55 ; 96-98
Hanon No.56 (Kırık oktav gamlar) ; 98-104
Hanon No.57 (Oktav arpejler) ; 104-106
Hanon No.58 (Tutulan oktavlar) ; 107-108
Hanon No.59 ; 109-110
Hanon No.60 (Tremolo) ; 111-116` },
  { key: "czerny-849", file: "09_Czerny_Op_849.pdf", title: "Czerny · Op. 849 Études de Mécanisme", branch: 'Piyano', pieces: `
Etüt No.1 ; 2-3
Etüt No.2 ; 4-5
Etüt No.3 ; 6-7
Etüt No.4 ; 7-8
Etüt No.5 ; 9
Etüt No.6 ; 10-11
Etüt No.7 ; 12-13
Etüt No.8 ; 14-15
Etüt No.9 ; 15-16
Etüt No.10 ; 17
Etüt No.11 ; 18-19
Etüt No.12 ; 20-21
Etüt No.13 ; 22-23
Etüt No.14 ; 24-25
Etüt No.15 ; 26-27
Etüt No.16 ; 28-29
Etüt No.17 ; 30-31
Etüt No.18 ; 32-33
Etüt No.19 ; 34-35
Etüt No.20 ; 36-37
Etüt No.21 ; 38-39
Etüt No.22 ; 40-41
Etüt No.23 ; 42-43
Etüt No.24 ; 44-45
Etüt No.25 ; 46-47
Etüt No.26 ; 48-49
Etüt No.27 ; 50-51
Etüt No.28 ; 52
Etüt No.29 ; 53
Etüt No.30 ; 54-55` },
  { key: "burgmuller-109", file: "10_Burgmuller_Op_109.pdf", title: "Burgmüller · Op. 109 – 18 Karakteristik Etüt", branch: 'Piyano', pieces: `
No.1 Confidence ; 1-2
No.2 Les Perles ; 3-4
No.3 Le Retour du Pâtre ; 5-6
No.4 Les Bohémiens ; 7-8
No.5 La Source ; 9-10
No.6 L'enjouée ; 11
No.7 Berceuse ; 12
No.8 Agitato ; 13-14
No.9 La Cloche des Matines ; 15-16
No.10 La Vélocité ; 17-18
No.11 La Sérénade ; 19-20
No.12 Le Réveil dans les Bois ; 21-22
No.13 L'Orage ; 23-24
No.14 Refrain du Gondolier ; 25-26
No.15 Les Sylphes ; 27-28
No.16 La Séparation ; 29-30
No.17 La Marche ; 31-32
No.18 La Fileuse ; 33-34` },
  { key: "clementi-36", file: "11_Clementi_Op_36_Alti_Sonatin.pdf", title: "Clementi · Op. 36 – Altı Sonatin", branch: 'Piyano', pieces: `
Sonatin Op.36 No.1 (Do majör) ; 3-5
Sonatin Op.36 No.2 (Sol majör) ; 6-10
Sonatin Op.36 No.3 (Do majör) ; 11-15
Sonatin Op.36 No.4 (Fa majör) ; 16-21
Sonatin Op.36 No.5 (Re majör) ; 22-31
Sonatin Op.36 No.6 (Re majör) ; 32-38` },
  { key: "czerny-299", file: "12_Czerny_Op_299.pdf", title: "Czerny · Op. 299 Schule der Geläufigkeit", branch: 'Piyano', pieces: `
Etüt No.1 ; 4-5
Etüt No.2 ; 5-6
Etüt No.3 ; 6-7
Etüt No.4 ; 8-9
Etüt No.5 ; 9-11
Etüt No.6 ; 12-13
Etüt No.7 ; 14-15
Etüt No.8 ; 16-19
Etüt No.9 ; 20-23
Etüt No.10 ; 24-25
Etüt No.11 ; 26-27
Etüt No.12 ; 28-29
Etüt No.13 ; 30-33
Etüt No.14 ; 34-35
Etüt No.15 ; 36-37
Etüt No.16 ; 38-41
Etüt No.17 ; 42-43
Etüt No.18 ; 44-45
Etüt No.19 ; 46-47
Etüt No.20 ; 48-51
Etüt No.21 ; 52-53
Etüt No.22 ; 54-55
Etüt No.23 ; 56-59
Etüt No.24 ; 59-61
Etüt No.25 ; 62-63
Etüt No.26 ; 64-66
Etüt No.27 ; 66-67
Etüt No.28 ; 68-69
Etüt No.29 ; 70-71
Etüt No.30 ; 72-73
Etüt No.31 ; 74-77
Etüt No.32 ; 78-79
Etüt No.33 ; 80-81
Etüt No.34 ; 82-84
Etüt No.35 ; 85-86
Etüt No.36 ; 86-89
Etüt No.37 ; 90-92
Etüt No.38 ; 93-95
Etüt No.39 ; 96-98
Etüt No.40 ; 99-103` },
];
