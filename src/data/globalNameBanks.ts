import {
  AsianLeagueId,
  CareerState,
  Club,
  ClubDnaId,
  FormationId,
  NationId,
  PlayerAttributes,
  Position,
  TeamInstructions,
  WorldManagerTacticalStyle,
} from '../types/game';

export interface CountryNamePool {
  nationality: string;
  first: string[];
  last: string[];
  diasporaFirst?: string[];
  diasporaLast?: string[];
  diasporaChance?: number; // 0..0.30 realistic modern diaspora ratio
}

export const GLOBAL_NAME_BANKS: Record<string, CountryNamePool> = {
  England: {
    nationality: 'England',
    first: [
      'Oliver', 'Harry', 'Jack', 'George', 'Charlie', 'Thomas', 'Alfie', 'Oscar', 'William', 'James',
      'Henry', 'Leo', 'Archie', 'Ethan', 'Lucas', 'Freddie', 'Theo', 'Liam', 'Mason', 'Jude',
      'Callum', 'Declan', 'Cole', 'Kieran', 'Ben', 'Luke', 'Sam', 'Jordan', 'Lewis', 'Kyle',
      'Harvey', 'Elliot', 'Morgan', 'Connor', 'Ryan', 'Aaron', 'Joe', 'Dominic', 'Toby', 'Nathan',
    ],
    last: [
      'Smith', 'Jones', 'Taylor', 'Brown', 'Williams', 'Wilson', 'Johnson', 'Davies', 'Robinson', 'Wright',
      'Thompson', 'Evans', 'Walker', 'White', 'Roberts', 'Green', 'Hall', 'Wood', 'Jackson', 'Clarke',
      'Ward', 'Turner', 'Carter', 'Phillips', 'Mitchell', 'Adams', 'Campbell', 'Anderson', 'Allen', 'Cook',
      'Bailey', 'Cooper', 'Richardson', 'Cox', 'Howard', 'Brooks', 'Bennett', 'Gray', 'Hughes', 'Barker',
      'Harrison', 'Foster', 'Chapman', 'Mason', 'Shaw', 'Ellis', 'Palmer', 'Gordon', 'Fletcher', 'Dawson',
    ],
    diasporaFirst: ['Marcus', 'Bukayo', 'Jadon', 'Raheem', 'Eberechi', 'Tyrick', 'Kobbie', 'Rico', 'Noni', 'Reece', 'Trent', 'Levi', 'Dev', 'Zain'],
    diasporaLast: ['Sterling', 'Saka', 'Eze', 'Guehi', 'Mainoo', 'Madueke', 'Colwill', 'Patel', 'Osei', 'Adebayo', 'Choudhury', 'Bassey', 'Okonkwo', 'Mensah'],
    diasporaChance: 0.14,
  },
  Spain: {
    nationality: 'Spain',
    first: [
      'Alejandro', 'Daniel', 'Pablo', 'Adrián', 'Álvaro', 'Diego', 'David', 'Mario', 'Javier', 'Sergio',
      'Hugo', 'Martín', 'Lucas', 'Mateo', 'Leo', 'Carlos', 'Iker', 'Unai', 'Mikel', 'Gorka',
      'Marc', 'Pau', 'Ferran', 'Eric', 'Arnau', 'Pol', 'Raúl', 'Rubén', 'Iván', 'Óscar',
      'Víctor', 'Jorge', 'Marcos', 'Nicolás', 'Miguel', 'Gonzalo', 'Aitor', 'Asier', 'Borja', 'Rodrigo',
    ],
    last: [
      'García', 'Rodríguez', 'González', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Martín',
      'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez',
      'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina',
      'Morales', 'Suárez', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Iglesias',
      'Vega', 'Medina', 'Cortés', 'Castillo', 'Santos', 'Guerrero', 'Lozano', 'Cano', 'Prieto', 'Méndez',
    ],
    diasporaFirst: ['Lamine', 'Nico', 'Ansu', 'Samu', 'Dean'],
    diasporaLast: ['Yamal', 'Williams', 'Fati', 'Omorodion', 'Huijsen'],
    diasporaChance: 0.06,
  },
  Italy: {
    nationality: 'Italy',
    first: [
      'Leonardo', 'Francesco', 'Alessandro', 'Lorenzo', 'Mattia', 'Andrea', 'Gabriele', 'Riccardo', 'Tommaso', 'Edoardo',
      'Matteo', 'Federico', 'Niccolò', 'Davide', 'Luca', 'Marco', 'Simone', 'Filippo', 'Pietro', 'Giacomo',
      'Giovanni', 'Antonio', 'Stefano', 'Christian', 'Alessio', 'Daniele', 'Samuele', 'Manuel', 'Mirko', 'Fabio',
      'Gianluca', 'Emanuele', 'Michele', 'Nicola', 'Giorgio', 'Roberto', 'Alberto', 'Claudio', 'Valerio', 'Enrico',
    ],
    last: [
      'Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco',
      'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti',
      'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone',
      'Longo', 'Gentile', 'Martinelli', 'Vitale', 'Lombardo', 'Serra', 'Coppola', 'De Santis', 'D\'Angelo', 'Marchetti',
      'Parisi', 'Villa', 'Conte', 'Ferraro', 'Ferri', 'Fabbri', 'Bianco', 'Marini', 'Grasso', 'Valentini',
    ],
    diasporaFirst: ['Moise', 'Destiny', 'Wilfried', 'Caleb', 'Stephan'],
    diasporaLast: ['Kean', 'Udogie', 'Gnonto', 'Okoli', 'El Shaarawy'],
    diasporaChance: 0.06,
  },
  Germany: {
    nationality: 'Germany',
    first: [
      'Lukas', 'Leon', 'Finn', 'Jonas', 'Noah', 'Paul', 'Felix', 'Maximilian', 'Julian', 'Tim',
      'Moritz', 'Niklas', 'Jan', 'Philipp', 'Florian', 'Tobias', 'Fabian', 'Sebastian', 'Marcel', 'Kevin',
      'Dennis', 'Patrick', 'Dominik', 'Alexander', 'Benjamin', 'Joshua', 'Kai', 'Lennart', 'Tom', 'Robin',
      'Nico', 'Timo', 'Yannick', 'Marius', 'Pascal', 'Christian', 'Stefan', 'Markus', 'Matthias', 'Bastian',
    ],
    last: [
      'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann',
      'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann',
      'Braun', 'Krüger', 'Hofmann', 'Hartmann', 'Lange', 'Schmitt', 'Werner', 'Schmitz', 'Krause', 'Meier',
      'Lehmann', 'Schmid', 'Schulze', 'Maier', 'Köhler', 'Herrmann', 'König', 'Walter', 'Mayer', 'Huber',
      'Kaiser', 'Fuchs', 'Peters', 'Lang', 'Scholz', 'Möller', 'Weiß', 'Jung', 'Hahn', 'Keller',
    ],
    diasporaFirst: ['İlkay', 'Jamal', 'Leroy', 'Karim', 'Deniz', 'Emre', 'Antonio', 'Jonathan', 'Serge', 'Can'],
    diasporaLast: ['Gündoğan', 'Musiala', 'Sané', 'Adeyemi', 'Undav', 'Can', 'Rüdiger', 'Tah', 'Demir', 'Yılmaz'],
    diasporaChance: 0.12,
  },
  France: {
    nationality: 'France',
    first: [
      'Lucas', 'Léo', 'Gabriel', 'Raphaël', 'Arthur', 'Louis', 'Jules', 'Adam', 'Maël', 'Hugo',
      'Liam', 'Noah', 'Ethan', 'Paul', 'Nathan', 'Théo', 'Antoine', 'Clément', 'Maxime', 'Alexandre',
      'Romain', 'Julien', 'Nicolas', 'Thomas', 'Benoît', 'Mathieu', 'Sébastien', 'Florian', 'Valentin', 'Adrien',
      'Quentin', 'Baptiste', 'Enzo', 'Corentin', 'Benjamin', 'Olivier', 'Aurélien', 'Matteo', 'Alexis', 'Guillaume',
    ],
    last: [
      'Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois', 'Moreau', 'Laurent',
      'Simon', 'Michel', 'Lefebvre', 'Leroy', 'Roux', 'David', 'Bertrand', 'Morel', 'Fournier', 'Girard',
      'Bonnet', 'Dupont', 'Lambert', 'Fontaine', 'Rousseau', 'Vincent', 'Muller', 'Lefevre', 'Faure', 'Andre',
      'Mercier', 'Blanc', 'Guerin', 'Boyer', 'Garnier', 'Chevalier', 'François', 'Legrand', 'Gauthier', 'Perrin',
    ],
    diasporaFirst: ['Kylian', 'Ousmane', 'Moussa', 'Ibrahima', 'Youssouf', 'Amine', 'Rayan', 'Eduardo', 'Randal', 'Marcus', 'Dayot', 'Malick', 'Nabil', 'Ismaël'],
    diasporaLast: ['Diallo', 'Konaté', 'Traoré', 'Camara', 'Fofana', 'Cissé', 'Ndiaye', 'Sissoko', 'Bamba', 'Toure', 'Kolo', 'Benali', 'Cherki', 'Saliba'],
    diasporaChance: 0.18,
  },
  Netherlands: {
    nationality: 'Netherlands',
    first: [
      'Daan', 'Sem', 'Lucas', 'Milan', 'Levi', 'Luuk', 'Bram', 'Noah', 'Finn', 'Jesse',
      'Thijs', 'Stijn', 'Sander', 'Lars', 'Timo', 'Joris', 'Wouter', 'Niels', 'Koen', 'Ruben',
      'Sven', 'Rick', 'Bas', 'Joost', 'Matthijs', 'Frenkie', 'Mees', 'Gijs', 'Ties', 'Cas',
      'Teun', 'Rens', 'Sam', 'Jeroen', 'Martijn', 'Bart', 'Stefan', 'Wout', 'Joey', 'Micky',
    ],
    last: [
      'de Jong', 'Jansen', 'de Vries', 'van den Berg', 'van Dijk', 'Bakker', 'Janssen', 'Visser', 'Smit', 'Meijer',
      'de Boer', 'Mulder', 'de Groot', 'Bos', 'Vos', 'Peters', 'Hendriks', 'van Leeuwen', 'Dekker', 'Brouwer',
      'de Wit', 'Dijkstra', 'Smits', 'de Graaf', 'van der Meer', 'van der Linden', 'Kok', 'Jacobs', 'de Haan', 'Vermeer',
      'van den Heuvel', 'van der Veen', 'van den Broek', 'de Bruijn', 'van der Heijden', 'Schouten', 'van Beek', 'Willems', 'van Vliet', 'Kramer',
      'Koopman', 'Kuipers', 'Verhoeven', 'Koster', 'Prins', 'Blom', 'Huisman', 'Hoekstra', 'Veerman', 'de Ligt',
    ],
    diasporaFirst: ['Tijjani', 'Quinten', 'Jorrel', 'Denzel', 'Cody', 'Ryan', 'Jeremie', 'Noa', 'Lutsharel', 'Brian', 'Ian', 'Xavi'],
    diasporaLast: ['Reijnders', 'Timber', 'Hato', 'Dumfries', 'Gakpo', 'Gravenberch', 'Frimpong', 'Malen', 'Geertruida', 'Brobbey', 'Aké', 'Simons'],
    diasporaChance: 0.14,
  },
  Portugal: {
    nationality: 'Portugal',
    first: [
      'João', 'Diogo', 'Tiago', 'Pedro', 'Gonçalo', 'Martim', 'Rodrigo', 'Francisco', 'Afonso', 'Tomás',
      'Miguel', 'Rafael', 'André', 'Rui', 'Nuno', 'Bruno', 'Bernardo', 'Rúben', 'Vítor', 'Fábio',
      'Henrique', 'Duarte', 'Guilherme', 'Lourenço', 'Vasco', 'Salvador', 'David', 'Daniel', 'Sérgio', 'Ricardo',
      'Paulo', 'Luís', 'Carlos', 'Hugo', 'Renato', 'Nelson', 'Filipe', 'Flávio', 'Hélder', 'Cláudio',
    ],
    last: [
      'Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Jesus', 'Sousa',
      'Fernandes', 'Gonçalves', 'Gomes', 'Lopes', 'Marques', 'Alves', 'Almeida', 'Ribeiro', 'Pinto', 'Carvalho',
      'Teixeira', 'Moreira', 'Correia', 'Mendes', 'Nunes', 'Soares', 'Vieira', 'Monteiro', 'Cardoso', 'Rocha',
      'Neves', 'Coelho', 'Cruz', 'Cunha', 'Pires', 'Ramos', 'Reis', 'Simões', 'Antunes', 'Matos',
      'Fonseca', 'Machado', 'Araújo', 'Barbosa', 'Tavares', 'Lourenço', 'Castro', 'Figueiredo', 'Azevedo', 'Freitas',
    ],
    diasporaFirst: ['Nélson', 'Danilo', 'Geovany', 'Renato'],
    diasporaLast: ['Semedo', 'Mendes', 'Quenda', 'Veiga'],
    diasporaChance: 0.06,
  },
  Japan: {
    nationality: 'Japan',
    first: [
      'Haruto', 'Yuto', 'Sota', 'Ren', 'Riku', 'Kaito', 'Minato', 'Hinata', 'Aoi', 'Itsuki',
      'Takumi', 'Kaoru', 'Daichi', 'Takefusa', 'Junya', 'Ao', 'Ritsu', 'Wataru', 'Ko', 'Yukinari',
      'Ayase', 'Kyogo', 'Keito', 'Reo', 'Hidemasa', 'Shogo', 'Koki', 'Ryoya', 'Satoshi', 'Daizen',
      'Kenta', 'Sho', 'Yuki', 'Kenzo', 'Taisei', 'Kazuki', 'Naoki', 'Tatsuya', 'Masato', 'Ryosuke',
    ],
    last: [
      'Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato',
      'Yoshida', 'Yamada', 'Sasaki', 'Yamaguchi', 'Matsumoto', 'Inoue', 'Kimura', 'Hayashi', 'Shimizu', 'Yamazaki',
      'Mori', 'Abe', 'Ikeda', 'Hashimoto', 'Yamashita', 'Ishikawa', 'Nakajima', 'Maeda', 'Fujita', 'Ogawa',
      'Goto', 'Okada', 'Hasegawa', 'Murakami', 'Kondo', 'Ishii', 'Saito', 'Sakamoto', 'Endo', 'Aoki',
      'Fujii', 'Nishimura', 'Fukuda', 'Ota', 'Miura', 'Fujiwara', 'Okamoto', 'Matsuda', 'Nakagawa', 'Nakano',
    ],
  },
  'South Korea': {
    nationality: 'South Korea',
    first: [
      'Min-jae', 'Heung-min', 'Kang-in', 'Hee-chan', 'In-beom', 'Jae-sung', 'Young-gwon', 'Jin-su', 'Tae-hwan', 'Seung-gyu',
      'Hyun-woo', 'Jun-ho', 'Seung-ho', 'Jin-gyu', 'Gue-sung', 'Hyeon-gyu', 'Min-hyuk', 'Ji-sung', 'Dong-gyeong', 'Won-sang',
      'Sang-bin', 'Yong-woo', 'Jae-won', 'Seung-won', 'Hyun-seok', 'Jun-seo', 'Do-hyun', 'Si-woo', 'Ha-jun', 'Seo-jun',
      'Ye-jun', 'Ji-ho', 'Ju-won', 'Gun-woo', 'Woo-jin', 'Min-jun', 'Tae-yang', 'Hyeon-su', 'Sung-min', 'Jung-hoon',
    ],
    last: [
      'Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Cho', 'Yoon', 'Jang', 'Lim',
      'Han', 'Oh', 'Seo', 'Shin', 'Kwon', 'Hwang', 'Ahn', 'Song', 'Jeon', 'Hong',
      'Yoo', 'Ko', 'Moon', 'Yang', 'Son', 'Bae', 'Baek', 'Heo', 'Noh', 'Nam',
      'Sim', 'Ha', 'Joo', 'Koo', 'Kwak', 'Seong', 'Cha', 'Woo', 'Jin', 'Na',
    ],
  },
  'Saudi Arabia': {
    nationality: 'Saudi Arabia',
    first: [
      'Salem', 'Salman', 'Firas', 'Saud', 'Hassan', 'Ali', 'Mohamed', 'Nasser', 'Abdulelah', 'Sultan',
      'Yasser', 'Abdullah', 'Fahad', 'Nawaf', 'Saleh', 'Sami', 'Ayman', 'Musab', 'Marwan', 'Faisal',
      'Khalid', 'Omar', 'Tariq', 'Abdulrahman', 'Turki', 'Bandar', 'Majed', 'Ziyad', 'Hamed', 'Saad',
      'Rayan', 'Bader', 'Rakan', 'Yousef', 'Ibrahim', 'Ahmed', 'Waleed', 'Mansour', 'Muhannad', 'Hussain',
    ],
    last: [
      'Al-Dawsari', 'Al-Faraj', 'Al-Buraikan', 'Abdulhamid', 'Al-Tambakti', 'Al-Bulayhi', 'Kanno', 'Al-Malki', 'Al-Ghannam', 'Al-Shahrani',
      'Al-Khaibari', 'Al-Owais', 'Al-Aqidi', 'Al-Shehri', 'Al-Najei', 'Al-Juwayr', 'Al-Ghamdi', 'Al-Sahafi', 'Al-Harbi', 'Al-Amri',
      'Al-Qahtani', 'Al-Otaibi', 'Al-Zahrani', 'Al-Dosari', 'Al-Mutairi', 'Al-Subaie', 'Al-Shammari', 'Al-Enazi', 'Al-Rashidi', 'Al-Juhani',
      'Al-Sulaiman', 'Al-Asmari', 'Al-Yami', 'Al-Bishi', 'Al-Ahmadi', 'Al-Ruwaili', 'Al-Thunayan', 'Al-Muwallad', 'Al-Hawsawi', 'Al-Harthi',
    ],
  },
  China: {
    nationality: 'China',
    first: [
      'Lei', 'Yuning', 'Shihao', 'Pengfei', 'Zhunyi', 'Chenjie', 'Shenglong', 'Haoyang', 'Shangyuan', 'Yang',
      'Dalei', 'Junling', 'Liangming', 'Zexiang', 'Hetao', 'Yuanyi', 'Haijian', 'Tianyi', 'Ziming', 'Weijun',
      'Qiuming', 'Dun', 'Binbin', 'Jian', 'Xi', 'Ke', 'Linpeng', 'Guangtai', 'Wenjun', 'Hao',
      'Bo', 'Jie', 'Fei', 'Tao', 'Chao', 'Peng', 'Wei', 'Jun', 'Ming', 'Zhe',
    ],
    last: [
      'Wu', 'Zhang', 'Wei', 'Wang', 'Li', 'Liu', 'Chen', 'Yang', 'Huang', 'Zhao',
      'Zhou', 'Xu', 'Sun', 'Ma', 'Zhu', 'Hu', 'Guo', 'He', 'Lin', 'Gao',
      'Luo', 'Zheng', 'Liang', 'Xie', 'Song', 'Tang', 'Han', 'Feng', 'Yu', 'Dong',
      'Xiao', 'Cheng', 'Cao', 'Yuan', 'Deng', 'Fu', 'Shen', 'Zeng', 'Peng', 'Jiang',
    ],
  },
  Qatar: {
    nationality: 'Qatar',
    first: [
      'Akram', 'Almoez', 'Hassan', 'Abdulaziz', 'Karim', 'Tarek', 'Homam', 'Jassem', 'Meshaal', 'Saad',
      'Yusuf', 'Ahmed', 'Mohammed', 'Mostafa', 'Ismaeel', 'Bassam', 'Assim', 'Khalid', 'Sultan', 'Nasser',
      'Rashid', 'Abdullah', 'Tamim', 'Ali', 'Saud', 'Faisal', 'Hamed', 'Bader', 'Othman', 'Saleh',
    ],
    last: [
      'Afif', 'Ali', 'Al-Haydos', 'Hatem', 'Boudiaf', 'Salman', 'Ahmed', 'Gaber', 'Barsham', 'Al-Sheeb',
      'Abdurisag', 'Al-Ganehi', 'Waad', 'Meshaal', 'Mohammad', 'Al-Rawi', 'Madibo', 'Al-Ahrak', 'Muneer', 'Al-Brake',
      'Al-Marri', 'Al-Kuwari', 'Al-Mansoori', 'Al-Sulaiti', 'Al-Mohannadi', 'Al-Kabi', 'Al-Thani', 'Al-Naimi', 'Al-Subaie', 'Al-Dosari',
    ],
  },
  Australia: {
    nationality: 'Australia',
    first: [
      'Mathew', 'Jackson', 'Harry', 'Craig', 'Riley', 'Connor', 'Aiden', 'Cameron', 'Jordan', 'Mitchell',
      'Adam', 'Brandon', 'Kye', 'Nathaniel', 'Lewis', 'Samuel', 'Lachlan', 'Callum', 'Liam', 'Noah',
      'Ethan', 'Oliver', 'Jack', 'Joshua', 'Ryan', 'Daniel', 'Luke', 'Jake', 'Dylan', 'Cooper',
      'Harrison', 'Thomas', 'Benjamin', 'Nicholas', 'Anthony', 'Toby', 'Blake', 'Caleb', 'Owen', 'Max',
    ],
    last: [
      'Ryan', 'Irvine', 'Souttar', 'Goodwin', 'McGree', 'Metcalfe', 'O\'Neill', 'Burgess', 'Baccus', 'Bos',
      'Duke', 'Taggart', 'Rowles', 'Atkinson', 'Miller', 'Boyle', 'Strain', 'Nisbet', 'Smith', 'Jones',
      'Williams', 'Brown', 'Wilson', 'Taylor', 'Anderson', 'Thomas', 'White', 'Martin', 'Kelly', 'Murphy',
    ],
    diasporaFirst: ['Nestory', 'Garang', 'Kusini', 'Aziz', 'Ajdin', 'Alessandro', 'Apostolos', 'Keanu'],
    diasporaLast: ['Irankunda', 'Kuol', 'Yengi', 'Behich', 'Hrustic', 'Circati', 'Borrello', 'Gauci', 'Deng', 'Silvera'],
    diasporaChance: 0.16,
  },
  Thailand: {
    nationality: 'Thailand',
    first: [
      'Chanathip', 'Supachok', 'Suphanat', 'Supachai', 'Theerathon', 'Sarach', 'Weerathep', 'Peeradon', 'Ekanit', 'Pansa',
      'Kritsada', 'Jaroensak', 'Bordin', 'Teerasil', 'Patiwat', 'Saranon', 'Worachit', 'Poramet', 'Channarong', 'Teerasak',
      'Yotsakorn', 'Seksan', 'Akarapong', 'Kittipong', 'Santiphap', 'Nitipong', 'Anan', 'Pathompol', 'Korawich', 'Sasalak',
    ],
    last: [
      'Songkrasin', 'Sarachat', 'Mueanta', 'Chaided', 'Bunmathan', 'Yooyen', 'Pomphan', 'Chamratsamee', 'Panya', 'Hemviboon',
      'Kaman', 'Wonggorn', 'Phala', 'Dangda', 'Khammai', 'Anuin', 'Kanitsribampen', 'Arjvirai', 'Promsrikaew', 'Poeiphimai',
      'Burapha', 'Ratree', 'Pumwisat', 'Phuthawchueak', 'Channgom', 'Selanon', 'Yodsangwal', 'Haiprakhon', 'Tasa', 'Charoenrattanapirom',
    ],
    diasporaFirst: ['Nicholas', 'Elias', 'Jonathan', 'Ben'],
    diasporaLast: ['Mickelson', 'Dolah', 'Khemdee', 'Davis'],
    diasporaChance: 0.08,
  },
  Malaysia: {
    nationality: 'Malaysia',
    first: [
      'Arif', 'Faisal', 'Akhyar', 'Safawi', 'Syafiq', 'Shahrul', 'Syihan', 'Azri', 'Mukhairi', 'Haqimi',
      'Harith', 'Azam', 'Khuzaimi', 'Haziq', 'Nadzli', 'Aliff', 'Najmudin', 'Zikri', 'Syamer', 'Farizal',
      'Irfan', 'Hakimi', 'Aiman', 'Danish', 'Luqman', 'Hadi', 'Nabil', 'Farhan', 'Amirul', 'Rizal',
    ],
    last: [
      'Aiman', 'Halim', 'Rashid', 'Rasid', 'Ahmad', 'Saad', 'Hazmi', 'Ghani', 'Ajmal', 'Azim',
      'Haiqal', 'Azmi', 'Piee', 'Nadzli', 'Izwan', 'Akmal', 'Khalili', 'Hakim', 'Zainal', 'Iskandar',
      'Firdaus', 'Hafiz', 'Kutty', 'Marlias', 'Zakaria', 'Ismail', 'Hassan', 'Bakar', 'Rahman', 'Mansor',
    ],
    diasporaFirst: ['Darren', 'Brendan', 'Dominic', 'Stuart', 'Matthew', 'Dion', 'Daniel', 'Nooa'],
    diasporaLast: ['Lok', 'Gan', 'Tan', 'Ting', 'Wilkin', 'Davies', 'Cools', 'Laine', 'Lim', 'Wong'],
    diasporaChance: 0.16,
  },
  Vietnam: {
    nationality: 'Vietnam',
    first: [
      'Quang Hải', 'Hoàng Đức', 'Tiến Linh', 'Tuấn Hải', 'Văn Toàn', 'Công Phượng', 'Hùng Dũng', 'Ngọc Hải', 'Duy Mạnh', 'Thành Chung',
      'Việt Anh', 'Thanh Bình', 'Văn Hậu', 'Tấn Tài', 'Văn Thanh', 'Xuân Mạnh', 'Thái Sơn', 'Đình Bắc', 'Văn Khang', 'Vĩ Hào',
      'Văn Lâm', 'Đình Triệu', 'Trung Kiên', 'Minh Trọng', 'Tuấn Tài', 'Ngọc Tân', 'Hai Long', 'Minh Vương', 'Văn Trường', 'Quốc Việt',
    ],
    last: [
      'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng',
      'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý', 'Đoàn', 'Trương', 'Đinh', 'Quế',
    ],
  },
  Singapore: {
    nationality: 'Singapore',
    first: [
      'Ikhsan', 'Ilhan', 'Irfan', 'Hariss', 'Shahdan', 'Shawal', 'Faris', 'Hami', 'Safuwan', 'Amirul',
      'Hassan', 'Izwan', 'Syazwan', 'Shah', 'Nur', 'Danish', 'Zulfahmi', 'Zulqarnaen', 'Hafiz', 'Nazrul',
    ],
    last: [
      'Fandi', 'Harun', 'Sulaiman', 'Anuar', 'Ramli', 'Syahin', 'Baharudin', 'Adli', 'Sunny', 'Mahbud',
      'Buhari', 'Shahiran', 'Swandi', 'Qayyim', 'Suhaimi', 'Arifin', 'Sanizal', 'Nazari', 'Hamzah', 'Noor',
    ],
    diasporaFirst: ['Glenn', 'Lionel', 'Ryhan', 'Jacob', 'Daniel', 'Jared', 'Jordan', 'Joshua', 'Adam', 'Wei'],
    diasporaLast: ['Kweh', 'Tan', 'Goh', 'Lim', 'Ng', 'Teo', 'Stewart', 'Mahler', 'Pereira', 'Chua'],
    diasporaChance: 0.28,
  },

  // -------------------- GLOBAL EXPORT & INTERNATIONAL NATIONS --------------------
  Brazil: {
    nationality: 'Brazil',
    first: [
      'Gabriel', 'Matheus', 'Lucas', 'Pedro', 'Rafael', 'Bruno', 'Thiago', 'Vinícius', 'Rodrigo', 'Felipe',
      'Gustavo', 'Caio', 'Igor', 'Vitor', 'Danilo', 'André', 'João', 'Henrique', 'Eduardo', 'Diego',
      'Murilo', 'Breno', 'Kauã', 'Luan', 'Rayan', 'Savinho', 'Endrick', 'Estêvão', 'Luiz', 'Arthur',
    ],
    last: [
      'Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes',
      'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Soares', 'Fernandes', 'Vieira', 'Barbosa',
      'Rocha', 'Dias', 'Nascimento', 'Andrade', 'Moreira', 'Nunes', 'Marques', 'Machado', 'Mendes', 'Freitas',
    ],
  },
  Argentina: {
    nationality: 'Argentina',
    first: [
      'Julián', 'Lautaro', 'Enzo', 'Alexis', 'Rodrigo', 'Nahuel', 'Cristian', 'Lisandro', 'Nicolás', 'Emiliano',
      'Thiago', 'Alejandro', 'Valentín', 'Franco', 'Claudio', 'Exequiel', 'Giovani', 'Leandro', 'Gonzalo', 'Matías',
      'Facundo', 'Lucas', 'Federico', 'Tomás', 'Bautista', 'Joaquín', 'Mateo', 'Santiago', 'Agustín', 'Ignacio',
    ],
    last: [
      'González', 'Rodríguez', 'Gómez', 'Fernández', 'López', 'Díaz', 'Martínez', 'Pérez', 'Romero', 'Sánchez',
      'Álvarez', 'Torres', 'Ruiz', 'Ramírez', 'Flores', 'Acosta', 'Benítez', 'Medina', 'Suárez', 'Herrera',
      'Aguirre', 'Pereyra', 'Gutiérrez', 'Giménez', 'Molina', 'Silva', 'Castro', 'Rojas', 'Ortiz', 'Núñez',
    ],
  },
  Colombia: {
    nationality: 'Colombia',
    first: ['Luis', 'James', 'Jhon', 'Richard', 'Daniel', 'Jefferson', 'Mateus', 'Rafael', 'Carlos', 'Davinson', 'Yaser', 'Kevin', 'Jorge', 'Camilo', 'Juan', 'Andrés', 'Sebastián', 'Miguel'],
    last: ['Díaz', 'Rodríguez', 'Durán', 'Ríos', 'Muñoz', 'Lerma', 'Uribe', 'Borré', 'Cuesta', 'Sánchez', 'Asprilla', 'Castaño', 'Carrascal', 'Vargas', 'Quintero', 'Mojica', 'Lucumí', 'Arias'],
  },
  Uruguay: {
    nationality: 'Uruguay',
    first: ['Federico', 'Darwin', 'Ronald', 'Manuel', 'Rodrigo', 'Nahitan', 'Mathías', 'Maximiliano', 'Facundo', 'Nicolás', 'José', 'Sergio', 'Santiago', 'Agustín', 'Lucas', 'Bruno'],
    last: ['Valverde', 'Núñez', 'Araújo', 'Ugarte', 'Bentancur', 'Nández', 'Olivera', 'Pellistri', 'De la Cruz', 'Giménez', 'Rochet', 'Bueno', 'Canobbio', 'Viña', 'Torreira', 'Méndez'],
  },
  Chile: {
    nationality: 'Chile',
    first: ['Alexis', 'Arturo', 'Eduardo', 'Ben', 'Darío', 'Marcelino', 'Rodrigo', 'Paulo', 'Guillermo', 'Gabriel', 'Vicente', 'Lucas', 'Felipe', 'Matías', 'Diego', 'Carlos'],
    last: ['Sánchez', 'Vidal', 'Vargas', 'Osorio', 'Núñez', 'Echeverría', 'Díaz', 'Maripán', 'Suazo', 'Pizarro', 'Loyola', 'Valdés', 'Isla', 'Pulgar', 'Cortés', 'Aravena'],
  },
  Ecuador: {
    nationality: 'Ecuador',
    first: ['Moisés', 'Piero', 'Pervis', 'Willian', 'Gonzalo', 'Enner', 'Kendry', 'Jeremy', 'Alan', 'Ángelo', 'Félix', 'Carlos', 'Kevin', 'Jordy', 'Joel', 'Nilson'],
    last: ['Caicedo', 'Hincapié', 'Estupiñán', 'Pacho', 'Plata', 'Valencia', 'Páez', 'Sarmiento', 'Franco', 'Preciado', 'Torres', 'Gruezo', 'Rodríguez', 'Ordóñez', 'Minda', 'Angulo'],
  },
  Croatia: {
    nationality: 'Croatia',
    first: ['Luka', 'Joško', 'Mateo', 'Marcelo', 'Andrej', 'Dominik', 'Lovro', 'Martin', 'Petar', 'Mario', 'Ivan', 'Bruno', 'Ante', 'Borna', 'Josip', 'Marin'],
    last: ['Modrić', 'Gvardiol', 'Kovačić', 'Brozović', 'Kramarić', 'Livaković', 'Majer', 'Baturina', 'Sučić', 'Pašalić', 'Perišić', 'Petković', 'Budimir', 'Sosa', 'Stanišić', 'Šutalo'],
  },
  Serbia: {
    nationality: 'Serbia',
    first: ['Dušan', 'Aleksandar', 'Sergej', 'Nikola', 'Strahinja', 'Predrag', 'Lazar', 'Saša', 'Andrija', 'Filip', 'Nemanja', 'Ivan', 'Marko', 'Veljko', 'Stefan', 'Miloš'],
    last: ['Vlahović', 'Mitrović', 'Milinković', 'Milenković', 'Pavlović', 'Rajković', 'Samardžić', 'Lukić', 'Živković', 'Kostić', 'Gudelj', 'Ilić', 'Grujić', 'Birmančević', 'Jović', 'Maksimović'],
  },
  Belgium: {
    nationality: 'Belgium',
    first: ['Kevin', 'Leandro', 'Charles', 'Arthur', 'Zeno', 'Wout', 'Timothy', 'Koen', 'Arne', 'Maxim', 'Thibaut', 'Jan', 'Thomas', 'Hans', 'Matz', 'Olivier'],
    last: ['De Bruyne', 'Trossard', 'De Ketelaere', 'Theate', 'Debast', 'Faes', 'Castagne', 'Casteels', 'Engels', 'De Cuyper', 'Courtois', 'Vertonghen', 'Meunier', 'Vanaken', 'Sels', 'Mertens'],
    diasporaFirst: ['Romelu', 'Jérémy', 'Amadou', 'Youri', 'Johan', 'Loïs', 'Dodi', 'Malick'],
    diasporaLast: ['Lukaku', 'Doku', 'Onana', 'Tielemans', 'Bakayoko', 'Openda', 'Lukebakio', 'Fofana'],
    diasporaChance: 0.16,
  },
  Sweden: {
    nationality: 'Sweden',
    first: ['Viktor', 'Lucas', 'Hugo', 'Emil', 'Gabriel', 'Victor', 'Carl', 'Robin', 'Jens', 'Mattias', 'Sebastian', 'Filip', 'Gustav', 'Erik', 'Linus', 'Jesper'],
    last: ['Gyökeres', 'Bergvall', 'Larsson', 'Forsberg', 'Gudmundsson', 'Lindelöf', 'Starfelt', 'Olsen', 'Svanberg', 'Nanasi', 'Ekdal', 'Holm', 'Karlsson', 'Johansson', 'Andersson', 'Nilsson'],
    diasporaFirst: ['Alexander', 'Dejan', 'Anthony', 'Yasin', 'Isak'],
    diasporaLast: ['Isak', 'Kulusevski', 'Elanga', 'Ayari', 'Hien', 'Cajuste'],
    diasporaChance: 0.12,
  },
  Norway: {
    nationality: 'Norway',
    first: ['Erling', 'Martin', 'Alexander', 'Oscar', 'Sander', 'Julian', 'Kristoffer', 'Leo', 'Morten', 'Patrick', 'Andreas', 'Fredrik', 'Jens', 'Hugo', 'David', 'Henrik'],
    last: ['Haaland', 'Ødegaard', 'Sørloth', 'Bobb', 'Berge', 'Ryerson', 'Ajer', 'Østigård', 'Thorsby', 'Berg', 'Schjelderup', 'Aursnes', 'Hauge', 'Vetlesen', 'Møller', 'Solbakken'],
    diasporaFirst: ['Antonio', 'Joshua'],
    diasporaLast: ['Nusa', 'King'],
    diasporaChance: 0.06,
  },
  Denmark: {
    nationality: 'Denmark',
    first: ['Rasmus', 'Christian', 'Pierre-Emile', 'Morten', 'Joachim', 'Andreas', 'Mikkel', 'Jonas', 'Kasper', 'Gustav', 'Victor', 'Alexander', 'Mads', 'Albert', 'Emil', 'Thomas'],
    last: ['Højlund', 'Eriksen', 'Højbjerg', 'Hjulmand', 'Andersen', 'Christensen', 'Damsgaard', 'Wind', 'Dolberg', 'Isaksen', 'Kristiansen', 'Hermansen', 'Grønbæk', 'Poulsen', 'Lindstrøm', 'Jensen'],
    diasporaFirst: ['Patrick', 'Yussuf'],
    diasporaLast: ['Dorgu', 'Bah'],
    diasporaChance: 0.06,
  },
  Switzerland: {
    nationality: 'Switzerland',
    first: ['Gregor', 'Remo', 'Fabian', 'Nico', 'Michel', 'Silvan', 'Yann', 'Lukas', 'Jonas', 'Cedric', 'Stefan', 'Philipp', 'Marco', 'Kevin', 'Noah', 'Ruben'],
    last: ['Kobel', 'Freuler', 'Rieder', 'Elvedi', 'Aebischer', 'Widmer', 'Sommer', 'Schär', 'Steffen', 'Zuber', 'Sierro', 'Keller', 'Brunner', 'Meier', 'Moser', 'Weber'],
    diasporaFirst: ['Granit', 'Manuel', 'Dan', 'Breel', 'Denis', 'Zeki', 'Ardon'],
    diasporaLast: ['Xhaka', 'Akanji', 'Ndoye', 'Embolo', 'Zakaria', 'Amdouni', 'Okafor', 'Jashari', 'Vargas'],
    diasporaChance: 0.16,
  },
  Austria: {
    nationality: 'Austria',
    first: ['Marcel', 'Konrad', 'Christoph', 'Nicolas', 'Philipp', 'Stefan', 'Patrick', 'Romano', 'Michael', 'Florian', 'Alexander', 'Maximilian', 'Leopold', 'Lukas', 'Tobias', 'Jakob'],
    last: ['Sabitzer', 'Laimer', 'Baumgartner', 'Seiwald', 'Lienhart', 'Posch', 'Wimmer', 'Schmid', 'Gregoritsch', 'Grillitsch', 'Prass', 'Wöber', 'Querfeld', 'Pentz', 'Trauner', 'Hofer'],
    diasporaFirst: ['David', 'Marko', 'Kevin'],
    diasporaLast: ['Alaba', 'Arnautović', 'Danso'],
    diasporaChance: 0.1,
  },
  Poland: {
    nationality: 'Poland',
    first: ['Robert', 'Piotr', 'Jakub', 'Nicola', 'Sebastian', 'Przemysław', 'Jan', 'Kacper', 'Karol', 'Adam', 'Krzysztof', 'Łukasz', 'Marcin', 'Mateusz', 'Bartosz', 'Tymoteusz'],
    last: ['Lewandowski', 'Zieliński', 'Kiwior', 'Zalewski', 'Szymański', 'Frankowski', 'Bednarek', 'Urbański', 'Świderski', 'Buksa', 'Piątek', 'Skorupski', 'Bułka', 'Bogusz', 'Bereszyński', 'Puchacz'],
  },
  Scotland: {
    nationality: 'Scotland',
    first: [
      'Andrew', 'Scott', 'John', 'Billy', 'Kieran', 'Aaron', 'Ryan', 'Lewis', 'Ben', 'Lyndon',
      'Callum', 'Kenny', 'Grant', 'Jack', 'Angus', 'Fraser', 'Rory', 'Craig', 'Stuart', 'Ross',
      'Cameron', 'Gregor', 'Alastair', 'Ewan',
    ],
    last: [
      'Robertson', 'McTominay', 'McGinn', 'Gilmour', 'Tierney', 'Hickey', 'Christie', 'Ferguson', 'Doak', 'Adams',
      'Dykes', 'McGregor', 'McLean', 'Hanley', 'Hendry', 'Gunn', 'Campbell', 'Stewart', 'Fraser', 'MacLeod',
      'Murray', 'Wallace', 'Boyd', 'Paterson',
    ],
  },
  Ireland: {
    nationality: 'Ireland',
    first: ['Caoimhín', 'Nathan', 'Dara', 'Seamus', 'Josh', 'Jason', 'Evan', 'Adam', 'Troy', 'Liam', 'Finn', 'Andrew', 'Ciarán', 'Ronan', 'Conor', 'Declan'],
    last: ['Kelleher', 'Collins', 'O\'Shea', 'Coleman', 'Cullen', 'Knight', 'Ferguson', 'Idah', 'Parrott', 'Scales', 'Azaz', 'Murphy', 'Kelly', 'Byrne', 'Walsh', 'Doyle'],
  },
  Wales: {
    nationality: 'Wales',
    first: ['Ben', 'Ethan', 'Joe', 'Neco', 'Harry', 'Brennan', 'Daniel', 'Jordan', 'Aaron', 'Connor', 'Chris', 'Kieffer', 'David', 'Owen', 'Gareth', 'Rhys'],
    last: ['Davies', 'Ampadu', 'Rodon', 'Williams', 'Wilson', 'Johnson', 'James', 'Ramsey', 'Roberts', 'Mepham', 'Moore', 'Brooks', 'Evans', 'Jones', 'Thomas', 'Hughes'],
  },
  Turkey: {
    nationality: 'Turkey',
    first: ['Hakan', 'Arda', 'Kenan', 'Ferdi', 'Orkun', 'Barış', 'Kerem', 'Merih', 'Çağlar', 'İsmail', 'Mert', 'Altay', 'Yunus', 'Semih', 'Salih', 'Emre'],
    last: ['Çalhanoğlu', 'Güler', 'Yıldız', 'Kadıoğlu', 'Kökçü', 'Yılmaz', 'Aktürkoğlu', 'Demiral', 'Söyüncü', 'Yüksek', 'Günok', 'Bayındır', 'Akgün', 'Kılıçsoy', 'Özcan', 'Kaya'],
  },
  'Czech Republic': {
    nationality: 'Czech Republic',
    first: ['Tomáš', 'Patrik', 'Adam', 'Ladislav', 'Vladimír', 'Lukáš', 'Ondřej', 'Matěj', 'Jan', 'David', 'Jakub', 'Václav', 'Pavel', 'Filip', 'Martin', 'Petr'],
    last: ['Souček', 'Schick', 'Hložek', 'Krejčí', 'Coufal', 'Provod', 'Lingr', 'Kovář', 'Kuchta', 'Jurásek', 'Šulc', 'Černý', 'Novák', 'Dvořák', 'Svoboda', 'Král'],
  },
  Ukraine: {
    nationality: 'Ukraine',
    first: ['Oleksandr', 'Mykhailo', 'Artem', 'Georgiy', 'Illya', 'Vitaliy', 'Andriy', 'Anatoliy', 'Viktor', 'Heorhiy', 'Roman', 'Volodymyr', 'Mykola', 'Taras', 'Maksym', 'Yukhym'],
    last: ['Zinchenko', 'Mudryk', 'Dovbyk', 'Sudakov', 'Zabarnyi', 'Mykolenko', 'Lunin', 'Trubin', 'Tsygankov', 'Brazhko', 'Yaremchuk', 'Matviyenko', 'Shaparenko', 'Stepanenko', 'Konoplia', 'Bondarenko'],
  },
  Greece: {
    nationality: 'Greece',
    first: ['Konstantinos', 'Evangelos', 'Fotis', 'Christos', 'Anastasios', 'Dimitris', 'Giorgos', 'Odysseas', 'Petros', 'Pantelis', 'Manolis', 'Giannis', 'Nikos', 'Vasilis', 'Kostas', 'Stefanos'],
    last: ['Mavropanos', 'Pavlidis', 'Ioannidis', 'Tzolis', 'Bakasetas', 'Giannoulis', 'Masouras', 'Vlachodimos', 'Mantalos', 'Hatzidiakos', 'Siopis', 'Konstantelias', 'Tsimikas', 'Koulierakis', 'Rota', 'Papadopoulos'],
  },
  Nigeria: {
    nationality: 'Nigeria',
    first: ['Victor', 'Ademola', 'Alex', 'Wilfred', 'Calvin', 'Ola', 'Samuel', 'Taiwo', 'Frank', 'Raphael', 'Fisayo', 'Nathan', 'Stanley', 'Semi', 'Kelechi', 'Chidera'],
    last: ['Osimhen', 'Lookman', 'Iwobi', 'Ndidi', 'Bassey', 'Aina', 'Chukwueze', 'Awoniyi', 'Onyeka', 'Onyedika', 'Dele-Bashiru', 'Tella', 'Nwabali', 'Ajayi', 'Iheanacho', 'Okafor'],
  },
  Morocco: {
    nationality: 'Morocco',
    first: ['Achraf', 'Brahim', 'Youssef', 'Sofyan', 'Nayef', 'Noussair', 'Azzedine', 'Bilal', 'Abde', 'Eliesse', 'Yassine', 'Ismael', 'Amine', 'Soufiane', 'Chadi', 'Adam'],
    last: ['Hakimi', 'Ziyech', 'En-Nesyri', 'Amrabat', 'Aguerd', 'Mazraoui', 'Ounahi', 'El Khannouss', 'Ezzalzouli', 'Ben Seghir', 'Bounou', 'Saibari', 'Adli', 'Rahimi', 'Riad', 'Aznou'],
  },
  Senegal: {
    nationality: 'Senegal',
    first: ['Sadio', 'Nicolas', 'Iliman', 'Pape', 'Ismaïla', 'Kalidou', 'Moussa', 'Habib', 'Lamine', 'Édouard', 'El Hadji', 'Idrissa', 'Pathé', 'Krépin', 'Boulaye', 'Mikayil'],
    last: ['Mané', 'Jackson', 'Ndiaye', 'Matar Sarr', 'Sarr', 'Koulibaly', 'Niakhaté', 'Diarra', 'Camara', 'Mendy', 'Diouf', 'Gueye', 'Ciss', 'Diatta', 'Dia', 'Faye'],
  },
  'Ivory Coast': {
    nationality: 'Ivory Coast',
    first: ['Franck', 'Sébastien', 'Simon', 'Evan', 'Odilon', 'Seko', 'Ibrahim', 'Oumar', 'Wilfried', 'Amad', 'Karim', 'Yahia', 'Jean', 'Ghislain', 'Emmanuel', 'Guéla'],
    last: ['Kessié', 'Haller', 'Adingra', 'Ndicka', 'Kossounou', 'Fofana', 'Sangaré', 'Diakité', 'Singo', 'Diallo', 'Konaté', 'Seri', 'Konan', 'Agbadou', 'Doué', 'Boga'],
  },
  Ghana: {
    nationality: 'Ghana',
    first: ['Mohammed', 'Thomas', 'Antoine', 'Tariq', 'Abdul', 'Ernest', 'Jordan', 'Alexander', 'Alidu', 'Gideon', 'Salis', 'Elisha', 'Kamaldeen', 'Ibrahim', 'Lawrence', 'Kwesi'],
    last: ['Kudus', 'Partey', 'Semenyo', 'Lamptey', 'Fatawu', 'Nuamah', 'Ayew', 'Djiku', 'Seidu', 'Mensah', 'Abdul Samed', 'Owusu', 'Sulemana', 'Osman', 'Ati-Zigi', 'Boateng'],
  },
  Egypt: {
    nationality: 'Egypt',
    first: ['Mohamed', 'Omar', 'Mostafa', 'Emam', 'Marwan', 'Hamdy', 'Ahmed', 'Rami', 'Ibrahim', 'Nasser', 'Mahmoud', 'Karim', 'Hossam', 'Yasser', 'Tarek', 'Khaled'],
    last: ['Salah', 'Marmoush', 'Mohamed', 'Hassan', 'Ashour', 'Attia', 'Fathy', 'Hegazi', 'Rabia', 'Adel', 'Sayed', 'Maher', 'Saber', 'Fouad', 'Abdelmaguid', 'El-Shenawy'],
  },
  Cameroon: {
    nationality: 'Cameroon',
    first: ['André', 'Bryan', 'Carlos', 'Vincent', 'Frank', 'Karl', 'Nouhou', 'Jean-Charles', 'Jackson', 'Christian', 'Eric', 'Nicolas', 'Samuel', 'Olivier', 'Martin', 'Yvan'],
    last: ['Onana', 'Mbeumo', 'Baleba', 'Aboubakar', 'Anguissa', 'Toko Ekambi', 'Tolo', 'Castelletto', 'Tchatchoua', 'Bassogog', 'Choupo-Moting', 'Ngamaleu', 'Wooh', 'Ntcham', 'Hongla', 'Neyou'],
  },
  Algeria: {
    nationality: 'Algeria',
    first: ['Riyad', 'Ismaël', 'Rayan', 'Amine', 'Mohamed', 'Houssem', 'Ramy', 'Aïssa', 'Youcef', 'Farès', 'Nabil', 'Baghdad', 'Hicham', 'Jaouen', 'Yassine', 'Anis'],
    last: ['Mahrez', 'Bennacer', 'Aït-Nouri', 'Gouiri', 'Amoura', 'Aouar', 'Bensebaini', 'Mandi', 'Atal', 'Chaïbi', 'Bentaleb', 'Bounedjah', 'Boudaoui', 'Hadjam', 'Benzia', 'Hadj Moussa'],
  },
  USA: {
    nationality: 'USA',
    first: [
      'Christian', 'Weston', 'Tyler', 'Antonee', 'Chris', 'Brenden', 'Joe', 'Matt', 'Tanner', 'Josh',
      'Aidan', 'Patrick', 'Jack', 'Noah', 'Caleb', 'Logan', 'Ethan', 'Mason', 'Hunter', 'Cole',
      'Jordan', 'Austin', 'Dylan', 'Owen', 'Cameron', 'Brandon', 'Grant', 'Connor', 'Miles', 'Walker',
    ],
    last: [
      'Pulisic', 'McKennie', 'Adams', 'Robinson', 'Richards', 'Aaronson', 'Scally', 'Turner', 'Tessmann', 'Sargent',
      'Morris', 'Miller', 'Brooks', 'Carter', 'Wright', 'Walker', 'Zimmerman', 'Ream', 'Roldan', 'Busio',
      'Parks', 'Tolkin', 'Harriel', 'McGlynn', 'Wiley', 'Sullivan', 'Ferreira', 'Mihailovic', 'Callender', 'Brady',
    ],
    diasporaFirst: ['Folarin', 'Giovanni', 'Yunus', 'Timothy', 'Johnny', 'Malik', 'Ricardo', 'Sergiño', 'Diego', 'Jesús', 'Paxten', 'Cade'],
    diasporaLast: ['Balogun', 'Reyna', 'Musah', 'Weah', 'Cardoso', 'Tillman', 'Pepi', 'Dest', 'Luna', 'Vázquez', 'Cowell', 'Zendejas'],
    diasporaChance: 0.24,
  },
  Canada: {
    nationality: 'Canada',
    first: ['Alphonso', 'Jonathan', 'Stephen', 'Alistair', 'Derek', 'Tajon', 'Cyle', 'Ismaël', 'Moïse', 'Richie', 'Jacob', 'Liam', 'Dayne', 'Maxime', 'Mathieu', 'Theo'],
    last: ['Davies', 'David', 'Eustáquio', 'Johnston', 'Cornelius', 'Buchanan', 'Larin', 'Koné', 'Bombito', 'Laryea', 'Shaffelburg', 'Millar', 'St. Clair', 'Crépeau', 'Choinière', 'Bair'],
  },
  Mexico: {
    nationality: 'Mexico',
    first: ['Edson', 'Santiago', 'Raúl', 'Johan', 'César', 'Orbelín', 'Luis', 'Hirving', 'Julián', 'Roberto', 'Alexis', 'Jesús', 'Jorge', 'Israel', 'Rodrigo', 'Marcel'],
    last: ['Álvarez', 'Giménez', 'Jiménez', 'Vásquez', 'Montes', 'Pineda', 'Chávez', 'Lozano', 'Quiñones', 'Alvarado', 'Vega', 'Gallardo', 'Sánchez', 'Reyes', 'Huescas', 'Ruiz'],
  },
  Philippines: {
    nationality: 'Philippines',
    first: ['Kevin', 'Christian', 'Patrick', 'Mark', 'Neil', 'Sandro', 'Javier', 'Santiago', 'Amani', 'Rafael', 'Paolo', 'Miguel', 'Marco', 'Diego', 'Carlo', 'Angelo'],
    last: ['Mendoza', 'Reyes', 'Santos', 'Bautista', 'Villanueva', 'Cruz', 'Gayoso', 'Aguinaldo', 'Rublico', 'Soriano', 'Navarro', 'Castro', 'Dela Cruz', 'Garcia', 'Torres', 'Ramos'],
  },
  'New Zealand': {
    nationality: 'New Zealand',
    first: ['Chris', 'Liberato', 'Marko', 'Matthew', 'Callum', 'Sarpreet', 'Ben', 'Alex', 'Joe', 'Tyler', 'Elijah', 'Finn', 'Nando', 'Michael', 'Sam', 'Liam'],
    last: ['Wood', 'Cacace', 'Stamenic', 'Garbett', 'McCowatt', 'Singh', 'Old', 'Paulsen', 'Bell', 'Bindon', 'Just', 'Surman', 'Pijnaker', 'Boxall', 'Sutton', 'Roux'],
  },
  Iran: {
    nationality: 'Iran',
    first: ['Mehdi', 'Sardar', 'Alireza', 'Saman', 'Saeid', 'Mohammad', 'Ramin', 'Milad', 'Shoja', 'Hossein', 'Amir', 'Omid', 'Ali', 'Shahriyar', 'Reza', 'Ehsan'],
    last: ['Taremi', 'Azmoun', 'Jahanbakhsh', 'Ghoddos', 'Ezatolahi', 'Mohebi', 'Rezaeian', 'Mohammadi', 'Khalilzadeh', 'Kanaani', 'Beiranvand', 'Noorafkan', 'Gholizadeh', 'Moghanlou', 'Asadi', 'Hajsafi'],
  },
  Uzbekistan: {
    nationality: 'Uzbekistan',
    first: ['Eldor', 'Abdukodir', 'Abbosbek', 'Jaloliddin', 'Otabek', 'Oston', 'Rustam', 'Khojiakbar', 'Odiljon', 'Sherzod', 'Azizbek', 'Utkir', 'Bobur', 'Husniddin', 'Timur', 'Jamshid'],
    last: ['Shomurodov', 'Khusanov', 'Fayzullaev', 'Masharipov', 'Shukurov', 'Urunov', 'Ashurmatov', 'Alijonov', 'Hamrobekov', 'Nasrullaev', 'Turgunboev', 'Yusupov', 'Abdikholikov', 'Aliqulov', 'Kapadze', 'Iskanderov'],
  },
};

const NATIONALITY_ALIASES: Record<string, string> = {
  england: 'England',
  inggris: 'England',
  uk: 'England',
  'united kingdom': 'England',
  britain: 'England',
  spain: 'Spain',
  spanyol: 'Spain',
  italy: 'Italy',
  italia: 'Italy',
  germany: 'Germany',
  jerman: 'Germany',
  france: 'France',
  prancis: 'France',
  netherlands: 'Netherlands',
  belanda: 'Netherlands',
  holland: 'Netherlands',
  portugal: 'Portugal',
  japan: 'Japan',
  jepang: 'Japan',
  'south korea': 'South Korea',
  korea: 'South Korea',
  'korea selatan': 'South Korea',
  'republic of korea': 'South Korea',
  'saudi arabia': 'Saudi Arabia',
  'arab saudi': 'Saudi Arabia',
  china: 'China',
  tiongkok: 'China',
  cina: 'China',
  qatar: 'Qatar',
  australia: 'Australia',
  thailand: 'Thailand',
  malaysia: 'Malaysia',
  vietnam: 'Vietnam',
  singapore: 'Singapore',
  singapura: 'Singapore',
  indonesia: 'Indonesia',
  brazil: 'Brazil',
  brasil: 'Brazil',
  argentina: 'Argentina',
  colombia: 'Colombia',
  kolombia: 'Colombia',
  uruguay: 'Uruguay',
  chile: 'Chile',
  ecuador: 'Ecuador',
  croatia: 'Croatia',
  kroasia: 'Croatia',
  serbia: 'Serbia',
  belgium: 'Belgium',
  belgia: 'Belgium',
  sweden: 'Sweden',
  swedia: 'Sweden',
  norway: 'Norway',
  norwegia: 'Norway',
  denmark: 'Denmark',
  switzerland: 'Switzerland',
  swiss: 'Switzerland',
  austria: 'Austria',
  poland: 'Poland',
  polandia: 'Poland',
  scotland: 'Scotland',
  skotlandia: 'Scotland',
  ireland: 'Ireland',
  irlandia: 'Ireland',
  wales: 'Wales',
  turkey: 'Turkey',
  turki: 'Turkey',
  'czech republic': 'Czech Republic',
  czechia: 'Czech Republic',
  ukraine: 'Ukraine',
  ukraina: 'Ukraine',
  greece: 'Greece',
  yunani: 'Greece',
  nigeria: 'Nigeria',
  morocco: 'Morocco',
  maroko: 'Morocco',
  senegal: 'Senegal',
  'ivory coast': 'Ivory Coast',
  "cote d'ivoire": 'Ivory Coast',
  'côte d’ivoire': 'Ivory Coast',
  'pantai gading': 'Ivory Coast',
  ghana: 'Ghana',
  egypt: 'Egypt',
  mesir: 'Egypt',
  cameroon: 'Cameroon',
  kamerun: 'Cameroon',
  algeria: 'Algeria',
  aljazair: 'Algeria',
  usa: 'USA',
  'united states': 'USA',
  amerika: 'USA',
  canada: 'Canada',
  kanada: 'Canada',
  mexico: 'Mexico',
  meksiko: 'Mexico',
  philippines: 'Philippines',
  filipina: 'Philippines',
  'new zealand': 'New Zealand',
  iran: 'Iran',
  uzbekistan: 'Uzbekistan',
};

export function resolveCanonicalNationality(nationality?: string): string {
  if (!nationality) return 'England';
  const trimmed = nationality.trim();
  if (trimmed === 'Indonesia' || GLOBAL_NAME_BANKS[trimmed]) return trimmed;
  const lower = trimmed.toLowerCase();
  return NATIONALITY_ALIASES[lower] ?? trimmed;
}

const LEAGUE_IMPORT_POOLS: Record<NationId, Array<{ nat: string; weight: number }>> = {
  ENG: [
    { nat: 'France', weight: 16 }, { nat: 'Brazil', weight: 14 }, { nat: 'Spain', weight: 12 },
    { nat: 'Portugal', weight: 10 }, { nat: 'Netherlands', weight: 10 }, { nat: 'Argentina', weight: 9 },
    { nat: 'Scotland', weight: 9 }, { nat: 'Germany', weight: 7 }, { nat: 'Nigeria', weight: 7 },
    { nat: 'Belgium', weight: 6 }, { nat: 'Denmark', weight: 5 }, { nat: 'Norway', weight: 5 },
    { nat: 'Sweden', weight: 5 }, { nat: 'Ghana', weight: 5 }, { nat: 'USA', weight: 4 },
    { nat: 'Colombia', weight: 4 }, { nat: 'Ivory Coast', weight: 4 }, { nat: 'Japan', weight: 3 },
    { nat: 'Ireland', weight: 4 }, { nat: 'Wales', weight: 4 },
  ],
  ESP: [
    { nat: 'Argentina', weight: 22 }, { nat: 'Brazil', weight: 16 }, { nat: 'France', weight: 14 },
    { nat: 'Uruguay', weight: 11 }, { nat: 'Colombia', weight: 9 }, { nat: 'Portugal', weight: 9 },
    { nat: 'Morocco', weight: 7 }, { nat: 'Croatia', weight: 6 }, { nat: 'Serbia', weight: 6 },
    { nat: 'Belgium', weight: 5 }, { nat: 'Netherlands', weight: 5 }, { nat: 'Mexico', weight: 5 },
    { nat: 'Germany', weight: 4 }, { nat: 'Japan', weight: 3 },
  ],
  ITA: [
    { nat: 'Argentina', weight: 18 }, { nat: 'France', weight: 16 }, { nat: 'Brazil', weight: 14 },
    { nat: 'Netherlands', weight: 10 }, { nat: 'Croatia', weight: 10 }, { nat: 'Serbia', weight: 10 },
    { nat: 'Spain', weight: 8 }, { nat: 'Poland', weight: 8 }, { nat: 'Nigeria', weight: 7 },
    { nat: 'Switzerland', weight: 7 }, { nat: 'Colombia', weight: 6 }, { nat: 'Belgium', weight: 6 },
    { nat: 'Portugal', weight: 6 }, { nat: 'USA', weight: 5 },
  ],
  GER: [
    { nat: 'France', weight: 18 }, { nat: 'Austria', weight: 15 }, { nat: 'Switzerland', weight: 13 },
    { nat: 'Netherlands', weight: 12 }, { nat: 'Croatia', weight: 10 }, { nat: 'Denmark', weight: 9 },
    { nat: 'Japan', weight: 9 }, { nat: 'Brazil', weight: 8 }, { nat: 'Poland', weight: 8 },
    { nat: 'England', weight: 7 }, { nat: 'Belgium', weight: 6 }, { nat: 'South Korea', weight: 5 },
    { nat: 'Serbia', weight: 5 }, { nat: 'USA', weight: 5 },
  ],
  FRA: [
    { nat: 'Morocco', weight: 16 }, { nat: 'Senegal', weight: 15 }, { nat: 'Ivory Coast', weight: 15 },
    { nat: 'Brazil', weight: 14 }, { nat: 'Portugal', weight: 10 }, { nat: 'Argentina', weight: 8 },
    { nat: 'Belgium', weight: 8 }, { nat: 'Spain', weight: 7 }, { nat: 'Ghana', weight: 7 },
    { nat: 'Nigeria', weight: 6 }, { nat: 'Japan', weight: 6 }, { nat: 'Netherlands', weight: 5 },
    { nat: 'Switzerland', weight: 5 }, { nat: 'USA', weight: 4 }, { nat: 'Algeria', weight: 7 },
  ],
  NED: [
    { nat: 'Belgium', weight: 18 }, { nat: 'Germany', weight: 14 }, { nat: 'Denmark', weight: 12 },
    { nat: 'Sweden', weight: 12 }, { nat: 'Norway', weight: 11 }, { nat: 'Morocco', weight: 10 },
    { nat: 'Brazil', weight: 9 }, { nat: 'Japan', weight: 8 }, { nat: 'USA', weight: 7 },
    { nat: 'Mexico', weight: 6 }, { nat: 'Croatia', weight: 6 }, { nat: 'England', weight: 5 },
  ],
  POR: [
    { nat: 'Brazil', weight: 36 }, { nat: 'Spain', weight: 14 }, { nat: 'Argentina', weight: 10 },
    { nat: 'Colombia', weight: 9 }, { nat: 'Uruguay', weight: 7 }, { nat: 'France', weight: 7 },
    { nat: 'Japan', weight: 6 }, { nat: 'Nigeria', weight: 6 }, { nat: 'Denmark', weight: 5 },
    { nat: 'Sweden', weight: 5 }, { nat: 'Morocco', weight: 5 },
  ],
  JPN: [
    { nat: 'Brazil', weight: 42 }, { nat: 'South Korea', weight: 20 }, { nat: 'Australia', weight: 10 },
    { nat: 'Spain', weight: 8 }, { nat: 'Thailand', weight: 7 }, { nat: 'Colombia', weight: 6 },
    { nat: 'Netherlands', weight: 5 }, { nat: 'Germany', weight: 4 }, { nat: 'Sweden', weight: 4 },
  ],
  KOR: [
    { nat: 'Brazil', weight: 44 }, { nat: 'Japan', weight: 14 }, { nat: 'Australia', weight: 12 },
    { nat: 'Serbia', weight: 9 }, { nat: 'Croatia', weight: 8 }, { nat: 'Sweden', weight: 6 },
    { nat: 'Colombia', weight: 7 },
  ],
  KSA: [
    { nat: 'Brazil', weight: 22 }, { nat: 'Portugal', weight: 14 }, { nat: 'France', weight: 12 },
    { nat: 'Spain', weight: 11 }, { nat: 'Morocco', weight: 10 }, { nat: 'Senegal', weight: 9 },
    { nat: 'Serbia', weight: 8 }, { nat: 'Argentina', weight: 7 }, { nat: 'Egypt', weight: 7 },
    { nat: 'Ivory Coast', weight: 6 }, { nat: 'Nigeria', weight: 6 }, { nat: 'England', weight: 5 },
  ],
  CHN: [
    { nat: 'Brazil', weight: 38 }, { nat: 'South Korea', weight: 14 }, { nat: 'Croatia', weight: 12 },
    { nat: 'Serbia', weight: 10 }, { nat: 'Portugal', weight: 10 }, { nat: 'Ghana', weight: 8 },
    { nat: 'Nigeria', weight: 8 },
  ],
  QAT: [
    { nat: 'Brazil', weight: 24 }, { nat: 'Spain', weight: 18 }, { nat: 'Morocco', weight: 16 },
    { nat: 'Egypt', weight: 12 }, { nat: 'Portugal', weight: 10 }, { nat: 'France', weight: 10 },
    { nat: 'Argentina', weight: 10 },
  ],
  AUS: [
    { nat: 'England', weight: 24 }, { nat: 'Spain', weight: 16 }, { nat: 'Japan', weight: 16 },
    { nat: 'Brazil', weight: 14 }, { nat: 'Netherlands', weight: 10 }, { nat: 'Scotland', weight: 10 },
    { nat: 'New Zealand', weight: 10 },
  ],
  THA: [
    { nat: 'Brazil', weight: 36 }, { nat: 'Japan', weight: 20 }, { nat: 'South Korea', weight: 14 },
    { nat: 'Australia', weight: 10 }, { nat: 'Malaysia', weight: 6 }, { nat: 'Singapore', weight: 6 },
    { nat: 'Serbia', weight: 8 },
  ],
  MAS: [
    { nat: 'Brazil', weight: 32 }, { nat: 'Spain', weight: 14 }, { nat: 'Argentina', weight: 12 },
    { nat: 'Australia', weight: 12 }, { nat: 'Japan', weight: 10 }, { nat: 'South Korea', weight: 10 },
    { nat: 'Indonesia', weight: 5 }, { nat: 'Thailand', weight: 5 },
  ],
  VIE: [
    { nat: 'Brazil', weight: 46 }, { nat: 'Nigeria', weight: 16 }, { nat: 'Senegal', weight: 10 },
    { nat: 'Croatia', weight: 10 }, { nat: 'South Korea', weight: 10 }, { nat: 'Japan', weight: 8 },
  ],
  SGP: [
    { nat: 'Japan', weight: 28 }, { nat: 'Australia', weight: 18 }, { nat: 'Brazil', weight: 16 },
    { nat: 'Croatia', weight: 12 }, { nat: 'Netherlands', weight: 10 }, { nat: 'Spain', weight: 8 },
    { nat: 'Malaysia', weight: 8 },
  ],
  IDN: [
    { nat: 'Brazil', weight: 34 }, { nat: 'Portugal', weight: 14 }, { nat: 'Netherlands', weight: 14 },
    { nat: 'Japan', weight: 12 }, { nat: 'Argentina', weight: 10 }, { nat: 'Spain', weight: 8 },
    { nat: 'South Korea', weight: 8 },
  ],
  BRA: [
    { nat: 'Argentina', weight: 34 }, { nat: 'Uruguay', weight: 22 }, { nat: 'Colombia', weight: 18 },
    { nat: 'Chile', weight: 10 }, { nat: 'Ecuador', weight: 8 }, { nat: 'Portugal', weight: 8 },
  ],
  USA: [
    { nat: 'Argentina', weight: 20 }, { nat: 'Colombia', weight: 14 }, { nat: 'Brazil', weight: 12 },
    { nat: 'Mexico', weight: 12 }, { nat: 'Canada', weight: 10 }, { nat: 'England', weight: 8 },
    { nat: 'Spain', weight: 8 }, { nat: 'Germany', weight: 6 }, { nat: 'France', weight: 5 },
    { nat: 'Uruguay', weight: 5 },
  ],
};

export function normalizeGlobalNameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

// Lazily built token index per country for fast O(1) name-nationality consistency validation
let countryTokenIndexCache: Map<string, { firstSet: Set<string>; lastSet: Set<string> }> | null = null;

function normToken(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9'-]/g, '')
    .trim();
}

function getCountryTokenIndex(): Map<string, { firstSet: Set<string>; lastSet: Set<string> }> {
  if (countryTokenIndexCache) return countryTokenIndexCache;
  const map = new Map<string, { firstSet: Set<string>; lastSet: Set<string> }>();
  for (const [nat, pool] of Object.entries(GLOBAL_NAME_BANKS)) {
    const firstSet = new Set<string>();
    const lastSet = new Set<string>();
    const addTokens = (arr: string[] | undefined, target: Set<string>) => {
      if (!arr) return;
      for (const item of arr) {
        const full = normToken(item);
        if (full) target.add(full);
        for (const part of item.split(/\s+/)) {
          const p = normToken(part);
          if (p.length >= 2) target.add(p);
        }
      }
    };
    addTokens(pool.first, firstSet);
    addTokens(pool.diasporaFirst, firstSet);
    addTokens(pool.last, lastSet);
    addTokens(pool.diasporaLast, lastSet);
    map.set(nat, { firstSet, lastSet });
  }
  countryTokenIndexCache = map;
  return map;
}

/**
 * Validates whether a player's name genuinely matches their nationality's authentic name bank
 * (including controlled modern diaspora pools and cultural surname-first order for CN/KR/VN).
 * Detects scrambled legacy names such as Asian names on Scottish players or Latin names on English players.
 */
export function isNameConsistentWithNationality(name: string, nationality: string): boolean {
  const canon = resolveCanonicalNationality(nationality);
  if (!name || !name.trim()) return false;
  if (canon === 'Indonesia') {
    return isAuthenticIndonesianBankName(name);
  }
  const index = getCountryTokenIndex();
  const entry = index.get(canon);
  if (!entry) return true; // Unknown custom nationality — leave untouched

  const trimmed = name.trim().replace(/^dr\.\s+/i, '');
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return false;

  const isFamilyFirst = canon === 'South Korea' || canon === 'China' || canon === 'Vietnam';

  if (isFamilyFirst) {
    const familyToken = normToken(parts[0]);
    const givenFull = normToken(parts.slice(1).join(' '));
    const givenFirst = normToken(parts[1].split('-')[0]);
    const givenRaw = normToken(parts[1]);
    return (
      entry.lastSet.has(familyToken) &&
      (entry.firstSet.has(givenFull) || entry.firstSet.has(givenRaw) || entry.firstSet.has(givenFirst))
    );
  }

  const firstToken = normToken(parts[0]);
  // Check remaining surname tokens (handles "van Dijk", "de Jong", "Al-Dawsari", "Smith-Jones" fallback)
  const restTokens = parts.slice(1);
  const restFull = normToken(restTokens.join(' '));
  const lastPrimary = normToken(restTokens[restTokens.length - 1].split('-')[0]);
  const lastFull = normToken(restTokens[restTokens.length - 1]);
  const secondToken = normToken(restTokens[0].split('-')[0]);

  const firstOk = entry.firstSet.has(firstToken);
  const lastOk =
    entry.lastSet.has(restFull) ||
    entry.lastSet.has(lastFull) ||
    entry.lastSet.has(lastPrimary) ||
    entry.lastSet.has(secondToken);

  return firstOk && lastOk;
}

export function pickForeignNationalityForNation(nationId: NationId, rng: () => number): string {
  const pool = LEAGUE_IMPORT_POOLS[nationId] ?? LEAGUE_IMPORT_POOLS.ENG;
  const total = pool.reduce((sum, item) => sum + item.weight, 0);
  let roll = rng() * total;
  for (const item of pool) {
    roll -= item.weight;
    if (roll <= 0) return item.nat;
  }
  return pool[0].nat;
}

export function generateProceduralNameForCountry(
  nationality: string,
  rng: () => number,
  usedNames: Set<string>,
  cityHint?: string,
  leagueUsedNames?: Set<string>,
): string {
  const canon = resolveCanonicalNationality(nationality);
  if (canon === 'Indonesia') {
    const res = generateAuthenticIndonesianName(rng, usedNames, {
      city: cityHint ?? 'Jakarta',
      allowDiaspora: true,
      leagueUsedNames,
    });
    return res.name;
  }

  const pool = GLOBAL_NAME_BANKS[canon] ?? GLOBAL_NAME_BANKS.England;
  const isFamilyFirst = canon === 'South Korea' || canon === 'China' || canon === 'Vietnam';

  const pickPair = (): { first: string; last: string } => {
    const useDiaspora =
      Boolean(pool.diasporaFirst?.length && pool.diasporaLast?.length) &&
      rng() < (pool.diasporaChance ?? 0.1);
    if (useDiaspora && pool.diasporaFirst && pool.diasporaLast) {
      const fPool = rng() < 0.7 ? pool.diasporaFirst : pool.first;
      const lPool = pool.diasporaLast;
      return {
        first: fPool[Math.floor(rng() * fPool.length) % fPool.length],
        last: lPool[Math.floor(rng() * lPool.length) % lPool.length],
      };
    }
    return {
      first: pool.first[Math.floor(rng() * pool.first.length) % pool.first.length],
      last: pool.last[Math.floor(rng() * pool.last.length) % pool.last.length],
    };
  };

  for (let attempt = 0; attempt < 40; attempt++) {
    const { first, last } = pickPair();
    if (first.toLowerCase() === last.toLowerCase()) continue;

    // Cultural naming convention: South Korea, China, Vietnam put Family Name first!
    const candidate = isFamilyFirst ? `${last} ${first}` : `${first} ${last}`;
    const key = normalizeGlobalNameKey(candidate);
    if (!usedNames.has(key) && (!leagueUsedNames || !leagueUsedNames.has(key))) {
      usedNames.add(key);
      leagueUsedNames?.add(key);
      return candidate;
    }
  }

  // Fallback with second surname from SAME country pool to guarantee strict global & league uniqueness
  for (let i = 0; i < 32; i++) {
    const first = pool.first[Math.floor(rng() * pool.first.length) % pool.first.length];
    const lastA = pool.last[Math.floor(rng() * pool.last.length) % pool.last.length];
    let lastB = pool.last[Math.floor(rng() * pool.last.length) % pool.last.length];
    if (lastB === lastA && pool.last.length > 1) {
      lastB = pool.last[(pool.last.indexOf(lastA) + 1) % pool.last.length];
    }
    const fallback = isFamilyFirst ? `${lastA} ${first}` : `${first} ${lastA}-${lastB}`;
    const key = normalizeGlobalNameKey(fallback);
    if (!usedNames.has(key) && (!leagueUsedNames || !leagueUsedNames.has(key))) {
      usedNames.add(key);
      leagueUsedNames?.add(key);
      return fallback;
    }
  }

  const first = pool.first[Math.floor(rng() * pool.first.length) % pool.first.length];
  const lastA = pool.last[Math.floor(rng() * pool.last.length) % pool.last.length];
  const lastB = pool.last[(pool.last.indexOf(lastA) + 1) % pool.last.length];
  const emergency = isFamilyFirst ? `${lastA} ${first}` : `${first} ${lastA}-${lastB}`;
  const key = normalizeGlobalNameKey(emergency);
  usedNames.add(key);
  leagueUsedNames?.add(key);
  return emergency;
}

function clampAttr(v: number): number {
  if (!Number.isFinite(v)) return 10;
  return Math.max(1, Math.min(20, Math.round(v)));
}

/**
 * Applies authentic tactical Club DNA + National Football Identity shaping to procedural attributes (FM 1..20 scale)
 */
export function applyClubDnaToAttributes(
  attrs: PlayerAttributes,
  dna: ClubDnaId,
  nationId: NationId,
  pos: Position,
  rng: () => number,
): PlayerAttributes {
  const next: PlayerAttributes = { ...attrs };
  const bump = (key: keyof PlayerAttributes, delta: number) => {
    next[key] = clampAttr(next[key] + delta + (rng() < 0.35 ? 1 : 0));
  };

  switch (dna) {
    case 'POSSESSION_LAB':
      bump('passing', 2);
      bump('vision', 2);
      bump('firstTouch', 1);
      bump('composure', 1);
      break;
    case 'HIGH_PRESS':
      bump('workRate', 2);
      bump('stamina', 2);
      bump('pace', 1);
      bump('acceleration', 1);
      if (pos !== 'GK') bump('tackling', 1);
      break;
    case 'CATENACCIO_CRAFT':
      bump('positioning', 2);
      bump('tackling', 2);
      bump('decisions', 1);
      bump('composure', 1);
      break;
    case 'WING_FLAIR':
      bump('dribbling', 2);
      bump('pace', 2);
      bump('acceleration', 1);
      bump('crossing', 1);
      break;
    case 'YOUTH_FACTORY':
      bump('firstTouch', 1);
      bump('dribbling', 1);
      bump('vision', 1);
      bump('acceleration', 1);
      break;
    case 'PHYSICAL_DIRECT':
      bump('strength', 2);
      bump('stamina', 2);
      bump('finishing', 1);
      bump('tackling', 1);
      break;
    default:
      bump('decisions', 1);
      bump('workRate', 1);
      break;
  }

  if (nationId === 'ESP' || nationId === 'JPN' || nationId === 'NED') {
    bump('passing', 1);
    bump('firstTouch', 1);
  } else if (nationId === 'ENG' || nationId === 'GER' || nationId === 'AUS' || nationId === 'USA') {
    bump('stamina', 1);
    bump('strength', 1);
  } else if (nationId === 'ITA') {
    bump('positioning', 1);
    bump('tackling', 1);
  } else if (nationId === 'POR' || nationId === 'FRA' || nationId === 'IDN' || nationId === 'THA' || nationId === 'BRA') {
    bump('dribbling', 1);
    bump('pace', 1);
  }

  return next;
}

// ============================================================================
// CONSOLIDATED INDONESIAN REGIONAL & SANITIZER POOLS (formerly nameBanks30.ts)
// ============================================================================

export type IndonesianNameRegion =
  | 'JAWA'
  | 'SUNDA_DKI'
  | 'SUMATRA_MELAYU'
  | 'SUMATRA_BATAK'
  | 'PAPUA_MALUKU'
  | 'SULAWESI_BUGIS'
  | 'SULAWESI_MINAHASA'
  | 'BALI_NUSA'
  | 'KALIMANTAN'
  | 'DIASPORA';

export interface RegionalNamePool {
  region: IndonesianNameRegion;
  labelId: string;
  labelEn: string;
  first: string[];
  last: string[];
}

export function normalizePlayerNameKey30(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export const INDONESIAN_REGIONAL_NAME_POOLS: Record<IndonesianNameRegion, RegionalNamePool> = {
  JAWA: {
    region: 'JAWA',
    labelId: 'Jawa Tengah / Timur / DIY',
    labelEn: 'Central / East Java & DIY',
    first: [
      'Aditya', 'Agung', 'Bagas', 'Bagus', 'Bayu', 'Bima', 'Bintang', 'Budi', 'Cahyo', 'Danang',
      'Darma', 'Dimas', 'Dwi', 'Eko', 'Fajar', 'Galih', 'Gilang', 'Guntur', 'Hadi', 'Hendra',
      'Ilham', 'Indra', 'Kurnia', 'Lukman', 'Naufal', 'Nugroho', 'Pandu', 'Pramono', 'Putra', 'Raka',
      'Rendy', 'Rian', 'Rizal', 'Satria', 'Seto', 'Sigit', 'Surya', 'Tegar', 'Teguh', 'Tri',
      'Wahyu', 'Wisnu', 'Yoga', 'Yuda', 'Yusuf', 'Zaki', 'Ardian', 'Fikri', 'Hafiz', 'Prasetya',
    ],
    last: [
      'Prasetyo', 'Nugroho', 'Santoso', 'Wibowo', 'Setiawan', 'Kurniawan', 'Purnomo', 'Widodo',
      'Susilo', 'Wijayanto', 'Haryanto', 'Raharjo', 'Saputro', 'Yulianto', 'Hermawan', 'Utomo',
      'Cahyono', 'Mahendra', 'Suryanto', 'Handoko', 'Kusuma', 'Pratama', 'Wicaksono', 'Hartono',
      'Setyawan', 'Wahyudi', 'Budiman', 'Sulistyo', 'Subagyo', 'Pramono', 'Sudrajat', 'Wardhana',
      'Prayoga', 'Pradipta', 'Suryadi', 'Anwar', 'Hidayat', 'Mulyono', 'Gunawan', 'Ramadhan',
    ],
  },
  SUNDA_DKI: {
    region: 'SUNDA_DKI',
    labelId: 'Jawa Barat / Banten / Jakarta',
    labelEn: 'West Java / Banten / Jakarta',
    first: [
      'Asep', 'Aldi', 'Alif', 'Angga', 'Ardi', 'Arief', 'Dadan', 'Daffa', 'Dede', 'Deni',
      'Fadil', 'Fajar', 'Farhan', 'Fauzan', 'Febri', 'Fikri', 'Galang', 'Gilang', 'Ginanjar', 'Hafizh',
      'Ilham', 'Iqbal', 'Irfan', 'Lutfi', 'Miftah', 'Muhammad', 'Nanda', 'Naufal', 'Rafi', 'Raka',
      'Rama', 'Rayhan', 'Rendi', 'Reza', 'Rian', 'Ridwan', 'Rizki', 'Sandi', 'Taufik', 'Wildan',
      'Yogi', 'Zidan', 'Agil', 'Bayu', 'Cecep', 'Hilman', 'Rizal', 'Syarif',
    ],
    last: [
      'Hidayat', 'Permana', 'Nugraha', 'Gumilar', 'Firmansyah', 'Kusumah', 'Lesmana', 'Maulana',
      'Ramadhan', 'Setiadi', 'Suryana', 'Wijaya', 'Pramana', 'Kurnia', 'Fadillah', 'Saepudin',
      'Budianto', 'Gunawan', 'Saputra', 'Syahputra', 'Pratama', 'Septian', 'Kosasih', 'Somantri',
      'Mulyana', 'Ramdani', 'Iskandar', 'Firdaus', 'Hakim', 'Putra', 'Wibisana', 'Herlambang',
      'Rachman', 'Taufik', 'Darajat', 'Suherman', 'Supriatna', 'Kurniawan',
    ],
  },
  SUMATRA_MELAYU: {
    region: 'SUMATRA_MELAYU',
    labelId: 'Sumatra (Aceh / Minang / Melayu)',
    labelEn: 'Sumatra (Aceh / Minang / Malay)',
    first: [
      'Teuku', 'Cutra', 'Fadhil', 'Zulkifli', 'Rasyid', 'Taufik', 'Faisal', 'Hafiz', 'Rahmat', 'Syahrizal',
      'Iskandar', 'Farhan', 'Ridwan', 'Arif', 'Akbar', 'Ilham', 'Khairul', 'Nazar', 'Rifki', 'Muzakir',
      'Syahrul', 'Zaki', 'Fikri', 'Ikhsan', 'Muhammad', 'Habib', 'Rizky', 'Fajar', 'Hendra', 'Alfarizi',
      'Bintang', 'Daffa', 'Reza', 'Yusuf', 'Azhar', 'Iqbal',
    ],
    last: [
      'Hakim', 'Fauzi', 'Tanjung', 'Nasution', 'Syahputra', 'Harahap', 'Lubis', 'Chaniago',
      'Piliang', 'Koto', 'Ramadhan', 'Saputra', 'Maulana', 'Siregar', 'Rasyid', 'Aulia',
      'Hidayat', 'Nugraha', 'Pratama', 'Putra', 'Firdaus', 'Kurniawan', 'Rahman', 'Syah',
      'Alamsyah', 'Bahri', 'Zulkarnain', 'Rizaldi', 'Pahlevi', 'Anshori',
    ],
  },
  SUMATRA_BATAK: {
    region: 'SUMATRA_BATAK',
    labelId: 'Sumatra Utara (Batak)',
    labelEn: 'North Sumatra (Batak)',
    first: [
      'Daniel', 'Josua', 'Samuel', 'Andreas', 'Christian', 'David', 'Michael', 'Kevin', 'Yohanes', 'Jefri',
      'Riko', 'Boni', 'Edo', 'Frans', 'Gideon', 'Hendrik', 'Immanuel', 'Jonathan', 'Lukas', 'Martin',
      'Nico', 'Obed', 'Pardamean', 'Reinhard', 'Sandro', 'Togu', 'Victor', 'Willy', 'Yosua', 'Poltak',
    ],
    last: [
      'Siregar', 'Simanjuntak', 'Panggabean', 'Situmorang', 'Nababan', 'Hutabarat', 'Sihombing', 'Sinaga',
      'Manullang', 'Tampubolon', 'Silalahi', 'Panjaitan', 'Nainggolan', 'Pasaribu', 'Ginting', 'Sembiring',
      'Tarigan', 'Siahaan', 'Purba', 'Simbolon', 'Manurung', 'Pardede', 'Hutapea', 'Marpaung',
    ],
  },
  PAPUA_MALUKU: {
    region: 'PAPUA_MALUKU',
    labelId: 'Papua & Maluku',
    labelEn: 'Papua & Maluku',
    first: [
      'Yohanes', 'Ricky', 'Yulius', 'Melkior', 'Frans', 'Ortis', 'Petrus', 'Samuel', 'Daniel', 'Lukas',
      'Alfons', 'Hendrik', 'Ferdinand', 'Marinus', 'Titus', 'Yosua', 'Rivaldo', 'Alberth', 'Patrich', 'Ruben',
      'Anis', 'Billy', 'David', 'Emanuel', 'Ferinando', 'Gervasius', 'Isak', 'Jhon', 'Kaleb', 'Marten',
      'Nando', 'Oktovianus', 'Piter', 'Ramdani', 'Rifad', 'Sani', 'Viktor', 'Yanto',
    ],
    last: [
      'Wanggai', 'Rumakiek', 'Bonai', 'Pahabol', 'Kogoya', 'Mofu', 'Womsiwor', 'Yoku', 'Numberi', 'Rumbiak',
      'Mandowen', 'Lestaluhu', 'Tuasalamony', 'Marasabessy', 'Pellu', 'Ohorella', 'Tuharea', 'Heumasse',
      'Basna', 'Wanewar', 'Ferre', 'Ayomi', 'Wamang', 'Kmur', 'Wenda', 'Pigai', 'Tabuni', 'Sroyer',
      'Kararbo', 'Rumaropen', 'Fakdawer', 'Sesa', 'Sanadi', 'Tahalele', 'Soukotta',
    ],
  },
  SULAWESI_BUGIS: {
    region: 'SULAWESI_BUGIS',
    labelId: 'Sulawesi Selatan (Bugis / Makassar)',
    labelEn: 'South Sulawesi (Bugis / Makassar)',
    first: [
      'Andi', 'Muhammad', 'Syamsul', 'Ardiansyah', 'Fadli', 'Rizky', 'Asrul', 'Haerul', 'Rusdi', 'Ikhsan',
      'Akbar', 'Ananda', 'Fajar', 'Ilham', 'Rahmat', 'Reza', 'Rifky', 'Salman', 'Sulthan', 'Syahrul',
      'Taufik', 'Wahyu', 'Zulkifli', 'Arfan', 'Dzaky', 'Mufid', 'Raehan', 'Syarif',
    ],
    last: [
      'Pratama', 'Bahar', 'Putra', 'Syahrul', 'Ramadhan', 'Hidayat', 'Kadir', 'Nur', 'Azis', 'Ilham',
      'Yusuf', 'Lasinari', 'Asraf', 'Tanjung', 'Hakim', 'Saputra', 'Maulana', 'Fauzan', 'Rasyid',
      'Makkasau', 'Pattiroi', 'Basri', 'Hamzah', 'Alamsyah', 'Mansyur', 'Syahputra', 'Nugraha',
    ],
  },
  SULAWESI_MINAHASA: {
    region: 'SULAWESI_MINAHASA',
    labelId: 'Sulawesi Utara (Minahasa)',
    labelEn: 'North Sulawesi (Minahasa)',
    first: [
      'Brayen', 'Calvin', 'Reinaldo', 'Christiano', 'Stevanus', 'Michael', 'Mario', 'Yosua', 'Fabian', 'Kevin',
      'Eksel', 'Gabriel', 'Joshua', 'Marco', 'Marcelino', 'Nathan', 'Rafael', 'Reynaldo', 'Vicky', 'Yerikho',
    ],
    last: [
      'Runtukahu', 'Roring', 'Lengkong', 'Mamuaya', 'Pangkerego', 'Sondakh', 'Sumual', 'Waworuntu',
      'Kandou', 'Tumbel', 'Wowor', 'Polii', 'Mandagi', 'Supit', 'Rumagit', 'Kalesaran', 'Tangkere', 'Pangemanan',
    ],
  },
  BALI_NUSA: {
    region: 'BALI_NUSA',
    labelId: 'Bali & Nusa Tenggara',
    labelEn: 'Bali & Nusa Tenggara',
    first: [
      'I Made', 'I Nyoman', 'I Ketut', 'I Putu', 'I Gede', 'Kadek', 'Komang', 'Putu', 'Made', 'Gede',
      'Ngurah', 'Agus', 'Bagus', 'Surya', 'Arya', 'Yosef', 'Frengky', 'Viktor', 'Lalu', 'Rama',
    ],
    last: [
      'Wirawan', 'Darmawan', 'Suardana', 'Mahendra', 'Surya', 'Pratama', 'Wijaya', 'Andika', 'Saputra',
      'Gunawan', 'Arya', 'Permana', 'Nugraha', 'Wibawa', 'Missa', 'Seran', 'Bria', 'Neno', 'Ratu', 'Hadi',
    ],
  },
  KALIMANTAN: {
    region: 'KALIMANTAN',
    labelId: 'Kalimantan (Banjar / Kutai / Dayak)',
    labelEn: 'Kalimantan (Banjar / Kutai / Dayak)',
    first: [
      'Muhammad', 'Ahmad', 'Noor', 'Rizky', 'Rendi', 'Wahyu', 'Hendra', 'Yogi', 'Bayu', 'Dedi',
      'Surya', 'Akbar', 'Fajar', 'Fikri', 'Galih', 'Hafiz', 'Ilham', 'Iqbal', 'Raka', 'Reza',
      'Syahrul', 'Taufik', 'Alif', 'Daffa', 'Farhan', 'Naufal', 'Rafi', 'Ridwan',
    ],
    last: [
      'Rifqi', 'Fauzi', 'Noor', 'Hidayat', 'Saputra', 'Pratama', 'Ramdani', 'Kusuma', 'Rahman', 'Hakim',
      'Firdaus', 'Maulana', 'Ramadhan', 'Wijaya', 'Nugroho', 'Syahputra', 'Setiawan', 'Putra', 'Anwar',
      'Gunawan', 'Kurniawan', 'Santoso', 'Wibowo', 'Iskandar',
    ],
  },
  DIASPORA: {
    region: 'DIASPORA',
    labelId: 'Diaspora Indonesia',
    labelEn: 'Indonesian Diaspora',
    first: [
      'Rafael', 'Nathan', 'Justin', 'Matthew', 'Liam', 'Owen', 'Noah', 'Lucas', 'Julian', 'Tim',
      'Dion', 'Jens', 'Calvin', 'Dean', 'Eliano', 'Kevin', 'Dylan', 'Ryan', 'Milan', 'Ruben',
    ],
    last: [
      'van der Berg', 'de Jong', 'Kramer', 'Bakker', 'Vermeer', 'Smit', 'Hendriks', 'Visser',
      'Meijer', 'van Dijk', 'Jansen', 'de Vries', 'Mulder', 'Brouwer', 'van Leeuwen', 'Dekker',
    ],
  },
};

export interface ForeignNamePool30 {
  nat: string;
  first: string[];
  last: string[];
}

export const FOREIGN_NAME_POOLS_30: ForeignNamePool30[] = Object.values(GLOBAL_NAME_BANKS).map((pool) => ({
  nat: pool.nationality,
  first: pool.first,
  last: pool.last,
}));

const ASIAN_LEAGUE_DEFAULT_NAT: Record<AsianLeagueId, string> = {
  J1_LEAGUE: 'Japan',
  K_LEAGUE_1: 'South Korea',
  THAI_LEAGUE_1: 'Thailand',
  MALAYSIA_SUPER: 'Malaysia',
  SAUDI_PRO: 'Saudi Arabia',
  A_LEAGUE: 'Australia',
  V_LEAGUE_1: 'Vietnam',
  SINGAPORE_PL: 'Singapore',
  CHINESE_SUPER: 'China',
  QATAR_STARS: 'Qatar',
};

export function resolveIndonesianRegionForCity(city?: string, clubName?: string): IndonesianNameRegion {
  const txt = `${city ?? ''} ${clubName ?? ''}`.toLowerCase();
  if (/jayapura|biak|mimika|sorong|wamena|papua|ternate|ambon|maluku|persipura|psbs|waanal|malut|persewar/.test(txt)) {
    return 'PAPUA_MALUKU';
  }
  if (/manado|minahasa|sulut|bitung|tomohon/.test(txt)) {
    return 'SULAWESI_MINAHASA';
  }
  if (/makassar|parepare|palu|sulawesi|psm|persipal|persibom|kendari/.test(txt)) {
    return 'SULAWESI_BUGIS';
  }
  if (/bali|gianyar|denpasar|lombok|mataram|kupang|ntt|ntb|persekabpas/.test(txt)) {
    return 'BALI_NUSA';
  }
  if (/medan|deli|karo|psms|batak|simalungun|pematangsiantar/.test(txt)) {
    return 'SUMATRA_BATAK';
  }
  if (/aceh|banda aceh|padang|semen padang|pekanbaru|psps|riau|palembang|sriwijaya|sumsel|lampung|jambi|bengkulu|persiraja/.test(txt)) {
    return 'SUMATRA_MELAYU';
  }
  if (/samarinda|balikpapan|banjarmasin|martapura|palangkaraya|pontianak|borneo|barito|persiba|kalteng/.test(txt)) {
    return 'KALIMANTAN';
  }
  if (/bandung|jakarta|bekasi|bogor|tangerang|banten|serang|cimahi|garut|tasik|cirebon|karawang|depok|persib|persija|persita|dewa|bhayangkara|persikabo|persikad|rans/.test(txt)) {
    return 'SUNDA_DKI';
  }
  return 'JAWA';
}

const ALL_LOCAL_REGIONS: IndonesianNameRegion[] = [
  'JAWA',
  'SUNDA_DKI',
  'SUMATRA_MELAYU',
  'SUMATRA_BATAK',
  'PAPUA_MALUKU',
  'SULAWESI_BUGIS',
  'SULAWESI_MINAHASA',
  'BALI_NUSA',
  'KALIMANTAN',
];

function pickItem<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export function generateAuthenticIndonesianName(
  rng: () => number,
  usedNames: Set<string>,
  options?: {
    city?: string;
    clubName?: string;
    allowDiaspora?: boolean;
    forceRegion?: IndonesianNameRegion;
    leagueUsedNames?: Set<string>;
  },
): { name: string; region: IndonesianNameRegion; regionLabelId: string; regionLabelEn: string } {
  const homeRegion =
    options?.forceRegion ?? resolveIndonesianRegionForCity(options?.city, options?.clubName);
  const leagueUsed = options?.leagueUsedNames;

  const rollRegion = (): IndonesianNameRegion => {
    if (options?.forceRegion) return options.forceRegion;
    const r = rng();
    if (r < 0.72) return homeRegion;
    if (options?.allowDiaspora && r > 0.94) return 'DIASPORA';
    return pickItem(ALL_LOCAL_REGIONS, rng);
  };

  for (let attempt = 0; attempt < 36; attempt++) {
    const region = rollRegion();
    const bank = INDONESIAN_REGIONAL_NAME_POOLS[region];
    const first = pickItem(bank.first, rng);
    const last = pickItem(bank.last, rng);
    if (first.toLowerCase() === last.toLowerCase()) continue;
    if (first.toLowerCase().includes(last.toLowerCase())) continue;

    const candidate = `${first} ${last}`;
    const key = normalizePlayerNameKey30(candidate);
    if (!usedNames.has(key) && (!leagueUsed || !leagueUsed.has(key))) {
      usedNames.add(key);
      leagueUsed?.add(key);
      return {
        name: candidate,
        region,
        regionLabelId: bank.labelId,
        regionLabelEn: bank.labelEn,
      };
    }
  }

  const bank = INDONESIAN_REGIONAL_NAME_POOLS[homeRegion];
  const initials = ['A.', 'B.', 'D.', 'F.', 'H.', 'M.', 'N.', 'P.', 'R.', 'S.', 'W.'];
  for (let i = 0; i < 40; i++) {
    const first = pickItem(bank.first, rng);
    const mid = pickItem(initials, rng);
    const last = pickItem(bank.last, rng);
    if (first.toLowerCase() === last.toLowerCase()) continue;
    const candidate = `${first} ${mid} ${last}`;
    const key = normalizePlayerNameKey30(candidate);
    if (!usedNames.has(key) && (!leagueUsed || !leagueUsed.has(key))) {
      usedNames.add(key);
      leagueUsed?.add(key);
      return {
        name: candidate,
        region: homeRegion,
        regionLabelId: bank.labelId,
        regionLabelEn: bank.labelEn,
      };
    }
  }

  const emergency = `${pickItem(bank.first, rng)} ${pickItem(bank.last, rng)}`;
  const key = normalizePlayerNameKey30(emergency);
  usedNames.add(key);
  leagueUsed?.add(key);
  return {
    name: emergency,
    region: homeRegion,
    regionLabelId: bank.labelId,
    regionLabelEn: bank.labelEn,
  };
}

let indonesianTokenCache: { firstSet: Set<string>; lastSet: Set<string> } | null = null;

export function isAuthenticIndonesianBankName(name: string): boolean {
  if (!name || !name.trim()) return false;
  if (!indonesianTokenCache) {
    const firstSet = new Set<string>();
    const lastSet = new Set<string>();
    for (const pool of Object.values(INDONESIAN_REGIONAL_NAME_POOLS)) {
      for (const f of pool.first) {
        firstSet.add(normToken(f));
        for (const p of f.split(/\s+/)) {
          if (p.length >= 2) firstSet.add(normToken(p));
        }
      }
      for (const l of pool.last) {
        lastSet.add(normToken(l));
        for (const p of l.split(/\s+/)) {
          if (p.length >= 2) lastSet.add(normToken(p));
        }
      }
    }
    indonesianTokenCache = { firstSet, lastSet };
  }
  const parts = name.trim().replace(/^dr\.\s+/i, '').split(/\s+/).filter(Boolean);
  if (parts.length < 2) return false;
  const firstToken = normToken(parts[0]);
  const lastFull = normToken(parts.slice(1).join(' '));
  const lastToken = normToken(parts[parts.length - 1]);
  return (
    indonesianTokenCache.firstSet.has(firstToken) &&
    (indonesianTokenCache.lastSet.has(lastFull) || indonesianTokenCache.lastSet.has(lastToken))
  );
}

export function generateAuthenticForeignName(
  rng: () => number,
  usedNames: Set<string>,
  preferredNat?: string,
  asianLeagueId?: AsianLeagueId,
): { name: string; nationality: string } {
  const rawNat =
    preferredNat ??
    (asianLeagueId ? ASIAN_LEAGUE_DEFAULT_NAT[asianLeagueId] : 'England');
  const canonNat = resolveCanonicalNationality(rawNat);
  const name = generateProceduralNameForCountry(canonNat, rng, usedNames);
  return { name, nationality: canonNat };
}

export function getAllRealLifePlayerNameKeys(): Set<string> {
  return new Set<string>();
}

export function sanitizeLegacyCareerPlayerNames(
  career: CareerState,
  options?: { forceAll?: boolean },
): {
  career: CareerState;
  renamedCount: number;
  dedupedCount: number;
  mismatchedCount: number;
} {
  const forceAll = options?.forceAll ?? false;
  const usedNames = new Set<string>();
  const renamedMap = new Map<string, string>();

  let seed = 30302027;
  for (let i = 0; i < career.id.length; i++) {
    seed = (seed * 31 + career.id.charCodeAt(i)) >>> 0;
  }
  const rng = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const allPlayers = Object.values(career.players);
  const nextPlayers: Record<string, (typeof career.players)[string]> = {};
  let renamedCount = 0;
  let dedupedCount = 0;
  let mismatchedCount = 0;

  const needsRepairIds = new Set<string>();
  if (!forceAll) {
    for (const p of allPlayers) {
      const canonNat = resolveCanonicalNationality(p.nationality);
      const key = normalizeGlobalNameKey(p.name);
      const consistent = isNameConsistentWithNationality(p.name, canonNat);
      if (consistent && key && !usedNames.has(key)) {
        usedNames.add(key);
        nextPlayers[p.id] = canonNat !== p.nationality ? { ...p, nationality: canonNat } : p;
      } else {
        needsRepairIds.add(p.id);
      }
    }
  } else {
    for (const p of allPlayers) needsRepairIds.add(p.id);
  }

  for (const p of allPlayers) {
    if (!needsRepairIds.has(p.id)) continue;
    const canonNat = resolveCanonicalNationality(p.nationality);
    const oldKey = normalizeGlobalNameKey(p.name);
    const wasDuplicate = usedNames.has(oldKey);
    const wasMismatch = !isNameConsistentWithNationality(p.name, canonNat);
    const club: Club | undefined = p.clubId ? career.clubs[p.clubId] : undefined;

    let newName: string;
    if (canonNat === 'Indonesia') {
      const gen = generateAuthenticIndonesianName(rng, usedNames, {
        city: club?.city,
        clubName: club?.name,
        allowDiaspora: p.age <= 22,
      });
      newName = gen.name;
    } else {
      newName = generateProceduralNameForCountry(canonNat, rng, usedNames, club?.city);
    }

    if (newName !== p.name || canonNat !== p.nationality) {
      renamedCount++;
      if (wasDuplicate) dedupedCount++;
      if (wasMismatch) mismatchedCount++;
      renamedMap.set(p.id, newName);
      nextPlayers[p.id] = { ...p, name: newName, nationality: canonNat };
    } else {
      usedNames.add(normalizeGlobalNameKey(p.name));
      nextPlayers[p.id] = p;
    }
  }

  if (renamedCount === 0) {
    return { career, renamedCount: 0, dedupedCount: 0, mismatchedCount: 0 };
  }

  const nextPreContracts = career.preContracts?.map((pc) =>
    renamedMap.has(pc.playerId) ? { ...pc, playerName: renamedMap.get(pc.playerId)! } : pc,
  );
  const nextLoans = career.activeLoans?.map((loan) =>
    renamedMap.has(loan.playerId) ? { ...loan, playerName: renamedMap.get(loan.playerId)! } : loan,
  );
  const nextClauses = career.activeTransferClauses?.map((cl) =>
    renamedMap.has(cl.playerId) ? { ...cl, playerName: renamedMap.get(cl.playerId)! } : cl,
  );
  const nextTransferFeed = career.transferFeed.map((tf) =>
    renamedMap.has(tf.playerId) ? { ...tf, playerName: renamedMap.get(tf.playerId)! } : tf,
  );

  return {
    career: {
      ...career,
      players: nextPlayers,
      preContracts: nextPreContracts,
      activeLoans: nextLoans,
      activeTransferClauses: nextClauses,
      transferFeed: nextTransferFeed,
    },
    renamedCount,
    dedupedCount,
    mismatchedCount,
  };
}

// ============================================================================
// World Manager Generator: Localized Name Generator, Real-World Presets & Style Mapper
// ============================================================================

export interface RealWorldManagerPreset {
  clubKeys: string[];
  name: string;
  nationality: string;
  age: number;
  preferredFormation: FormationId;
  tacticalStyle: WorldManagerTacticalStyle;
  attackingTendency: number;
  pressingIntensity: number;
  reputation: number;
  trophies: number;
  careerWins: number;
  careerMatches: number;
}

export const REAL_WORLD_MANAGER_PRESETS: RealWorldManagerPreset[] = [
  // England
  {
    clubKeys: ['manchester city', 'man city', 'mci'],
    name: 'Pep Guardiola',
    nationality: 'Spain',
    age: 55,
    preferredFormation: '3-2-4-1',
    tacticalStyle: 'Tiki-Taka',
    attackingTendency: 88,
    pressingIntensity: 84,
    reputation: 97,
    trophies: 14,
    careerWins: 328,
    careerMatches: 445,
  },
  {
    clubKeys: ['arsenal', 'ars'],
    name: 'Mikel Arteta',
    nationality: 'Spain',
    age: 44,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 82,
    pressingIntensity: 86,
    reputation: 89,
    trophies: 3,
    careerWins: 162,
    careerMatches: 268,
  },
  {
    clubKeys: ['liverpool', 'liv'],
    name: 'Arne Slot',
    nationality: 'Netherlands',
    age: 48,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 84,
    pressingIntensity: 88,
    reputation: 90,
    trophies: 4,
    careerWins: 185,
    careerMatches: 274,
  },
  {
    clubKeys: ['chelsea', 'che'],
    name: 'Enzo Maresca',
    nationality: 'Italy',
    age: 46,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Tiki-Taka',
    attackingTendency: 78,
    pressingIntensity: 76,
    reputation: 82,
    trophies: 2,
    careerWins: 96,
    careerMatches: 158,
  },
  {
    clubKeys: ['manchester united', 'man united', 'man utd', 'mun'],
    name: 'Ruben Amorim',
    nationality: 'Portugal',
    age: 41,
    preferredFormation: '3-4-2-1',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 79,
    pressingIntensity: 83,
    reputation: 85,
    trophies: 4,
    careerWins: 168,
    careerMatches: 242,
  },
  {
    clubKeys: ['tottenham', 'tottenham hotspur', 'spurs', 'tot'],
    name: 'Ange Postecoglou',
    nationality: 'Australia',
    age: 61,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 86,
    pressingIntensity: 85,
    reputation: 85,
    trophies: 5,
    careerWins: 174,
    careerMatches: 286,
  },
  {
    clubKeys: ['aston villa', 'avl'],
    name: 'Unai Emery',
    nationality: 'Spain',
    age: 54,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 76,
    pressingIntensity: 74,
    reputation: 89,
    trophies: 11,
    careerWins: 276,
    careerMatches: 468,
  },
  {
    clubKeys: ['newcastle', 'newcastle united', 'new'],
    name: 'Eddie Howe',
    nationality: 'England',
    age: 48,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 77,
    pressingIntensity: 84,
    reputation: 83,
    trophies: 2,
    careerWins: 164,
    careerMatches: 312,
  },
  // Spain
  {
    clubKeys: ['real madrid', 'rma'],
    name: 'Carlo Ancelotti',
    nationality: 'Italy',
    age: 66,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Balanced',
    attackingTendency: 80,
    pressingIntensity: 66,
    reputation: 96,
    trophies: 13,
    careerWins: 310,
    careerMatches: 458,
  },
  {
    clubKeys: ['barcelona', 'fc barcelona', 'bar', 'fcb'],
    name: 'Hansi Flick',
    nationality: 'Germany',
    age: 61,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 89,
    pressingIntensity: 91,
    reputation: 92,
    trophies: 8,
    careerWins: 158,
    careerMatches: 214,
  },
  {
    clubKeys: ['atletico madrid', 'atlético madrid', 'atm'],
    name: 'Diego Simeone',
    nationality: 'Argentina',
    age: 56,
    preferredFormation: '3-5-2',
    tacticalStyle: 'Low-Block Counter',
    attackingTendency: 54,
    pressingIntensity: 72,
    reputation: 91,
    trophies: 8,
    careerWins: 298,
    careerMatches: 472,
  },
  {
    clubKeys: ['athletic bilbao', 'athletic club', 'ath'],
    name: 'Ernesto Valverde',
    nationality: 'Spain',
    age: 62,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Wing Play',
    attackingTendency: 73,
    pressingIntensity: 78,
    reputation: 85,
    trophies: 6,
    careerWins: 245,
    careerMatches: 432,
  },
  // Italy
  {
    clubKeys: ['inter', 'inter milan', 'internazionale', 'int'],
    name: 'Simone Inzaghi',
    nationality: 'Italy',
    age: 50,
    preferredFormation: '3-5-2',
    tacticalStyle: 'Direct Counter',
    attackingTendency: 81,
    pressingIntensity: 76,
    reputation: 91,
    trophies: 7,
    careerWins: 224,
    careerMatches: 356,
  },
  {
    clubKeys: ['napoli', 'ssc napoli', 'nap'],
    name: 'Antonio Conte',
    nationality: 'Italy',
    age: 57,
    preferredFormation: '3-4-2-1',
    tacticalStyle: 'Low-Block Counter',
    attackingTendency: 72,
    pressingIntensity: 79,
    reputation: 91,
    trophies: 9,
    careerWins: 266,
    careerMatches: 412,
  },
  {
    clubKeys: ['ac milan', 'milan', 'mil'],
    name: 'Sérgio Conceição',
    nationality: 'Portugal',
    age: 51,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 78,
    pressingIntensity: 84,
    reputation: 84,
    trophies: 7,
    careerWins: 214,
    careerMatches: 332,
  },
  {
    clubKeys: ['juventus', 'juv'],
    name: 'Thiago Motta',
    nationality: 'Italy',
    age: 44,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 75,
    pressingIntensity: 78,
    reputation: 83,
    trophies: 1,
    careerWins: 102,
    careerMatches: 184,
  },
  {
    clubKeys: ['atalanta', 'ata'],
    name: 'Gian Piero Gasperini',
    nationality: 'Italy',
    age: 66,
    preferredFormation: '3-4-2-1',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 86,
    pressingIntensity: 90,
    reputation: 88,
    trophies: 2,
    careerWins: 248,
    careerMatches: 448,
  },
  {
    clubKeys: ['como', 'como 1907', 'com'],
    name: 'Cesc Fàbregas',
    nationality: 'Spain',
    age: 39,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 80,
    pressingIntensity: 82,
    reputation: 80,
    trophies: 1,
    careerWins: 56,
    careerMatches: 98,
  },
  {
    clubKeys: ['as roma', 'roma', 'rom'],
    name: 'Claudio Ranieri',
    nationality: 'Italy',
    age: 66,
    preferredFormation: '3-5-2',
    tacticalStyle: 'Catenaccio',
    attackingTendency: 52,
    pressingIntensity: 58,
    reputation: 86,
    trophies: 4,
    careerWins: 288,
    careerMatches: 545,
  },
  {
    clubKeys: ['bologna', 'bol'],
    name: 'Vincenzo Italiano',
    nationality: 'Italy',
    age: 48,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 79,
    pressingIntensity: 85,
    reputation: 80,
    trophies: 1,
    careerWins: 118,
    careerMatches: 224,
  },
  // Germany
  {
    clubKeys: ['bayern', 'bayern munich', 'fc bayern', 'bay'],
    name: 'Vincent Kompany',
    nationality: 'Belgium',
    age: 40,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 85,
    pressingIntensity: 86,
    reputation: 85,
    trophies: 2,
    careerWins: 116,
    careerMatches: 186,
  },
  {
    clubKeys: ['bayer leverkusen', 'leverkusen', 'b04'],
    name: 'Xabi Alonso',
    nationality: 'Spain',
    age: 44,
    preferredFormation: '3-4-2-1',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 84,
    pressingIntensity: 82,
    reputation: 90,
    trophies: 3,
    careerWins: 112,
    careerMatches: 158,
  },
  {
    clubKeys: ['borussia dortmund', 'dortmund', 'bvb'],
    name: 'Niko Kovač',
    nationality: 'Croatia',
    age: 54,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 77,
    pressingIntensity: 84,
    reputation: 83,
    trophies: 4,
    careerWins: 186,
    careerMatches: 332,
  },
  {
    clubKeys: ['rb leipzig', 'leipzig', 'rbl'],
    name: 'Marco Rose',
    nationality: 'Germany',
    age: 50,
    preferredFormation: '4-2-2-2',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 82,
    pressingIntensity: 89,
    reputation: 84,
    trophies: 3,
    careerWins: 174,
    careerMatches: 304,
  },
  // France
  {
    clubKeys: ['paris saint-germain', 'psg'],
    name: 'Luis Enrique',
    nationality: 'Spain',
    age: 56,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Tiki-Taka',
    attackingTendency: 87,
    pressingIntensity: 84,
    reputation: 91,
    trophies: 9,
    careerWins: 226,
    careerMatches: 336,
  },
  {
    clubKeys: ['olympique marseille', 'marseille', 'om'],
    name: 'Roberto De Zerbi',
    nationality: 'Italy',
    age: 47,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 84,
    pressingIntensity: 80,
    reputation: 84,
    trophies: 1,
    careerWins: 128,
    careerMatches: 244,
  },
  {
    clubKeys: ['as monaco', 'monaco', 'mon'],
    name: 'Adi Hütter',
    nationality: 'Austria',
    age: 56,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 80,
    pressingIntensity: 83,
    reputation: 82,
    trophies: 3,
    careerWins: 192,
    careerMatches: 348,
  },
  // Netherlands & Portugal
  {
    clubKeys: ['ajax', 'afc ajax', 'ajx'],
    name: 'Francesco Farioli',
    nationality: 'Italy',
    age: 37,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 77,
    pressingIntensity: 81,
    reputation: 79,
    trophies: 1,
    careerWins: 74,
    careerMatches: 126,
  },
  {
    clubKeys: ['psv', 'psv eindhoven'],
    name: 'Peter Bosz',
    nationality: 'Netherlands',
    age: 62,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 86,
    pressingIntensity: 88,
    reputation: 83,
    trophies: 3,
    careerWins: 215,
    careerMatches: 362,
  },
  {
    clubKeys: ['feyenoord', 'fey'],
    name: 'Robin van Persie',
    nationality: 'Netherlands',
    age: 43,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Wing Play',
    attackingTendency: 79,
    pressingIntensity: 78,
    reputation: 78,
    trophies: 1,
    careerWins: 48,
    careerMatches: 84,
  },
  {
    clubKeys: ['benfica', 'sl benfica', 'ben'],
    name: 'Bruno Lage',
    nationality: 'Portugal',
    age: 50,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Wing Play',
    attackingTendency: 79,
    pressingIntensity: 77,
    reputation: 81,
    trophies: 3,
    careerWins: 138,
    careerMatches: 224,
  },
  {
    clubKeys: ['sporting', 'sporting cp', 'scp'],
    name: 'Rui Borges',
    nationality: 'Portugal',
    age: 45,
    preferredFormation: '3-4-2-1',
    tacticalStyle: 'Direct Counter',
    attackingTendency: 78,
    pressingIntensity: 80,
    reputation: 79,
    trophies: 1,
    careerWins: 94,
    careerMatches: 162,
  },
  // Asia & Indonesia
  {
    clubKeys: ['al-hilal', 'al hilal', 'hil'],
    name: 'Jorge Jesus',
    nationality: 'Portugal',
    age: 65,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 85,
    pressingIntensity: 82,
    reputation: 88,
    trophies: 12,
    careerWins: 294,
    careerMatches: 438,
  },
  {
    clubKeys: ['al-nassr', 'al nassr', 'nas'],
    name: 'Stefano Pioli',
    nationality: 'Italy',
    age: 60,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Balanced',
    attackingTendency: 76,
    pressingIntensity: 74,
    reputation: 85,
    trophies: 2,
    careerWins: 228,
    careerMatches: 416,
  },
  {
    clubKeys: ['al-ittihad', 'al ittihad', 'itt'],
    name: 'Laurent Blanc',
    nationality: 'France',
    age: 60,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 77,
    pressingIntensity: 70,
    reputation: 84,
    trophies: 8,
    careerWins: 210,
    careerMatches: 334,
  },
  {
    clubKeys: ['vissel kobe', 'kob'],
    name: 'Takayuki Yoshida',
    nationality: 'Japan',
    age: 49,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 78,
    pressingIntensity: 83,
    reputation: 79,
    trophies: 3,
    careerWins: 118,
    careerMatches: 204,
  },
  {
    clubKeys: ['ulsan', 'ulsan hd', 'uls'],
    name: 'Kim Pan-gon',
    nationality: 'South Korea',
    age: 57,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 76,
    pressingIntensity: 79,
    reputation: 80,
    trophies: 3,
    careerWins: 126,
    careerMatches: 218,
  },
  {
    clubKeys: ['persib', 'persib bandung', 'psb'],
    name: 'Bojan Hodak',
    nationality: 'Croatia',
    age: 55,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Direct Counter',
    attackingTendency: 72,
    pressingIntensity: 74,
    reputation: 82,
    trophies: 5,
    careerWins: 146,
    careerMatches: 228,
  },
  {
    clubKeys: ['persija', 'persija jakarta', 'psj'],
    name: 'Carlos Peña',
    nationality: 'Spain',
    age: 43,
    preferredFormation: '3-5-2',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 74,
    pressingIntensity: 76,
    reputation: 74,
    trophies: 1,
    careerWins: 68,
    careerMatches: 124,
  },
  {
    clubKeys: ['persebaya', 'persebaya surabaya', 'per'],
    name: 'Paul Munster',
    nationality: 'Northern Ireland',
    age: 44,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Gegenpress',
    attackingTendency: 76,
    pressingIntensity: 81,
    reputation: 74,
    trophies: 1,
    careerWins: 76,
    careerMatches: 138,
  },
  {
    clubKeys: ['bali united', 'bal'],
    name: 'Stefano Cugurra',
    nationality: 'Brazil',
    age: 52,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Wing Play',
    attackingTendency: 74,
    pressingIntensity: 70,
    reputation: 79,
    trophies: 4,
    careerWins: 152,
    careerMatches: 254,
  },
  {
    clubKeys: ['psm makassar', 'psm'],
    name: 'Bernardo Tavares',
    nationality: 'Portugal',
    age: 46,
    preferredFormation: '3-5-2',
    tacticalStyle: 'Low-Block Counter',
    attackingTendency: 58,
    pressingIntensity: 71,
    reputation: 76,
    trophies: 2,
    careerWins: 92,
    careerMatches: 168,
  },
  {
    clubKeys: ['dewa united', 'dew'],
    name: 'Jan Olde Riekerink',
    nationality: 'Netherlands',
    age: 63,
    preferredFormation: '4-3-3',
    tacticalStyle: 'Tiki-Taka',
    attackingTendency: 80,
    pressingIntensity: 74,
    reputation: 76,
    trophies: 2,
    careerWins: 134,
    careerMatches: 262,
  },
  {
    clubKeys: ['borneo fc', 'borneo', 'bor'],
    name: 'Pieter Huistra',
    nationality: 'Netherlands',
    age: 59,
    preferredFormation: '4-2-3-1',
    tacticalStyle: 'Vertical Possession',
    attackingTendency: 77,
    pressingIntensity: 75,
    reputation: 76,
    trophies: 2,
    careerWins: 118,
    careerMatches: 210,
  },
];

export function findRealWorldManagerPreset(
  clubName: string,
  shortName?: string,
): RealWorldManagerPreset | undefined {
  const normName = clubName.trim().toLowerCase();
  const normShort = (shortName ?? '').trim().toLowerCase();
  for (const preset of REAL_WORLD_MANAGER_PRESETS) {
    if (
      preset.clubKeys.some(
        (k) =>
          normName === k ||
          (k.length >= 4 && normName.includes(k)) ||
          (normShort.length >= 3 && normShort === k),
      )
    ) {
      return preset;
    }
  }
  return undefined;
}

export function generateLocalizedManagerName(
  countryOrNation: string,
  rng: () => number,
  usedNames: Set<string>,
  city?: string,
  clubName?: string,
): { name: string; nationality: string } {
  const canonNat = resolveCanonicalNationality(countryOrNation || 'England');
  if (canonNat === 'Indonesia') {
    const gen = generateAuthenticIndonesianName(rng, usedNames, {
      city,
      clubName,
      allowDiaspora: false,
    });
    return { name: gen.name, nationality: 'Indonesia' };
  }
  const name = generateProceduralNameForCountry(canonNat, rng, usedNames, city);
  return { name, nationality: canonNat };
}

export function buildManagerTacticalInstructions(
  style: WorldManagerTacticalStyle,
  attackingTendency = 65,
  pressingIntensity = 65,
): Partial<TeamInstructions> {
  const highPress = pressingIntensity >= 78;
  const lowPress = pressingIntensity <= 48;
  const veryAttacking = attackingTendency >= 82;

  switch (style) {
    case 'Gegenpress':
      return {
        mentality: veryAttacking ? 'Attacking' : 'Positive',
        tempo: 'Much Higher',
        directness: 'Standard',
        width: 'Balanced',
        playOutFromBack: true,
        workBallIntoBox: false,
        counterPress: true,
        regroup: false,
        counterAttack: true,
        defensiveLine: 'High',
        lineOfEngagement: 'High',
        pressing: highPress ? 'Urgent' : 'High',
        defensiveCompactness: 'Compact',
        preventShortGk: true,
        offsideTrap: true,
        transitionBehavior: 'CounterPressHold',
        possessionRetention: 'Balanced',
      };
    case 'Tiki-Taka':
      return {
        mentality: veryAttacking ? 'Attacking' : 'Positive',
        tempo: 'Lower',
        directness: 'Shorter',
        width: 'Narrow',
        playOutFromBack: true,
        workBallIntoBox: true,
        counterPress: true,
        regroup: false,
        counterAttack: false,
        defensiveLine: 'High',
        lineOfEngagement: 'High',
        pressing: highPress ? 'High' : 'Standard',
        defensiveCompactness: 'Compact',
        preventShortGk: true,
        offsideTrap: true,
        transitionBehavior: 'ControlledBuild',
        possessionRetention: 'High',
      };
    case 'Vertical Possession':
      return {
        mentality: 'Positive',
        tempo: 'Higher',
        directness: 'Shorter',
        width: 'Balanced',
        playOutFromBack: true,
        workBallIntoBox: true,
        counterPress: true,
        regroup: false,
        counterAttack: true,
        defensiveLine: 'High',
        lineOfEngagement: 'Standard',
        pressing: highPress ? 'High' : 'Standard',
        defensiveCompactness: 'Standard',
        preventShortGk: false,
        offsideTrap: false,
        transitionBehavior: 'ControlledBuild',
        possessionRetention: 'High',
      };
    case 'Wing Play':
      return {
        mentality: veryAttacking ? 'Attacking' : 'Positive',
        tempo: 'Higher',
        directness: 'More Direct',
        width: 'Wide',
        attackFocus: 'BothFlanks',
        crossingStyle: 'Whipped',
        overlapFlanks: true,
        playOutFromBack: false,
        workBallIntoBox: false,
        counterPress: pressingIntensity >= 68,
        regroup: pressingIntensity < 68,
        counterAttack: true,
        defensiveLine: 'Standard',
        lineOfEngagement: 'Standard',
        pressing: highPress ? 'High' : 'Standard',
        defensiveCompactness: 'Standard',
        transitionBehavior: 'FastCounter',
        possessionRetention: 'Balanced',
      };
    case 'Low-Block Counter':
      return {
        mentality: 'Defensive',
        tempo: 'Higher',
        directness: 'More Direct',
        width: 'Narrow',
        playOutFromBack: false,
        workBallIntoBox: false,
        counterPress: false,
        regroup: true,
        counterAttack: true,
        defensiveLine: 'Low',
        lineOfEngagement: 'Low',
        pressing: lowPress ? 'Low' : 'Standard',
        defensiveCompactness: 'Compact',
        preventShortGk: false,
        offsideTrap: false,
        transitionBehavior: 'FastCounter',
        possessionRetention: 'Low',
      };
    case 'Catenaccio':
      return {
        mentality: attackingTendency <= 45 ? 'Very Defensive' : 'Defensive',
        tempo: 'Lower',
        directness: 'More Direct',
        width: 'Narrow',
        playOutFromBack: false,
        workBallIntoBox: false,
        counterPress: false,
        regroup: true,
        counterAttack: true,
        defensiveLine: 'Low',
        lineOfEngagement: 'Low',
        pressing: 'Low',
        defensiveCompactness: 'Compact',
        preventShortGk: false,
        offsideTrap: false,
        getStuckIn: true,
        transitionBehavior: 'ImmediateRegroup',
        possessionRetention: 'Low',
      };
    case 'Direct Counter':
      return {
        mentality: attackingTendency >= 72 ? 'Positive' : 'Balanced',
        tempo: 'Higher',
        directness: 'More Direct',
        width: 'Balanced',
        playOutFromBack: false,
        workBallIntoBox: false,
        counterPress: false,
        regroup: true,
        counterAttack: true,
        defensiveLine: 'Standard',
        lineOfEngagement: 'Low',
        pressing: pressingIntensity >= 72 ? 'High' : 'Standard',
        defensiveCompactness: 'Compact',
        preventShortGk: false,
        offsideTrap: false,
        transitionBehavior: 'FastCounter',
        possessionRetention: 'Low',
      };
    case 'Balanced':
    default:
      return {
        mentality: attackingTendency >= 75 ? 'Positive' : 'Balanced',
        tempo: 'Standard',
        directness: 'Standard',
        width: 'Balanced',
        playOutFromBack: true,
        workBallIntoBox: false,
        counterPress: pressingIntensity >= 70,
        regroup: pressingIntensity < 70,
        counterAttack: true,
        defensiveLine: 'Standard',
        lineOfEngagement: 'Standard',
        pressing: highPress ? 'High' : lowPress ? 'Low' : 'Standard',
        defensiveCompactness: 'Standard',
        transitionBehavior: 'ControlledBuild',
        possessionRetention: 'Balanced',
      };
  }
}

